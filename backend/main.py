import os
from datetime import datetime
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from auth import (
    COOKIE_NAME,
    SESSION_MAX_AGE,
    is_authenticated,
    issue_session_token,
    require_admin,
    verify_password,
)
from database import get_conn, init_db
from pairing import generate_pairs

DAY_ORDER = ["Monday", "Tuesday", "Wednesday", "Thursday"]

# Path to a built SPA (frontend/dist) copied in next to the backend at deploy time.
STATIC_DIR = Path(__file__).parent / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    yield


app = FastAPI(title="9xai Pair Selector", lifespan=lifespan)

# CORS only matters for local dev (Vite on :5173 talking to API on :8000).
# In production the SPA is served from the same origin, so CORS is a no-op.
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ----- Models -----

class ParticipantIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class Participant(BaseModel):
    id: int
    name: str


class Pair(BaseModel):
    id: int
    person_a: Participant
    person_b: Participant


class Day(BaseModel):
    id: int
    day_name: str
    generated_at: str
    pairs: list[Pair]
    sit_out: Participant | None = None


class LoginBody(BaseModel):
    password: str


# ----- Helpers -----

def _participants_by_id(conn) -> dict[int, Participant]:
    rows = conn.execute("SELECT id, name FROM participants").fetchall()
    return {r["id"]: Participant(id=r["id"], name=r["name"]) for r in rows}


def _serialize_days(conn) -> list[Day]:
    people = _participants_by_id(conn)
    day_rows = conn.execute(
        "SELECT id, day_name, generated_at FROM days"
    ).fetchall()
    result: list[Day] = []
    for d in day_rows:
        pair_rows = conn.execute(
            "SELECT id, person_a_id, person_b_id FROM pairs WHERE day_id = ? ORDER BY id",
            (d["id"],),
        ).fetchall()
        paired_ids: set[int] = set()
        pairs: list[Pair] = []
        for p in pair_rows:
            paired_ids.add(p["person_a_id"])
            paired_ids.add(p["person_b_id"])
            pairs.append(
                Pair(
                    id=p["id"],
                    person_a=people[p["person_a_id"]],
                    person_b=people[p["person_b_id"]],
                )
            )
        sit_out = None
        unpaired = [pid for pid in people if pid not in paired_ids]
        if len(unpaired) == 1:
            sit_out = people[unpaired[0]]
        result.append(
            Day(
                id=d["id"],
                day_name=d["day_name"],
                generated_at=d["generated_at"],
                pairs=pairs,
                sit_out=sit_out,
            )
        )
    result.sort(
        key=lambda x: DAY_ORDER.index(x.day_name) if x.day_name in DAY_ORDER else 99
    )
    return result


def _forbidden_pairs(conn) -> list[frozenset[int]]:
    rows = conn.execute("SELECT person_a_id, person_b_id FROM pairs").fetchall()
    return [frozenset({r["person_a_id"], r["person_b_id"]}) for r in rows]


def _next_day_name(conn) -> str | None:
    used = {
        r["day_name"]
        for r in conn.execute("SELECT day_name FROM days").fetchall()
    }
    for d in DAY_ORDER:
        if d not in used:
            return d
    return None


def _cookie_secure() -> bool:
    # Secure cookies over HTTPS only. Local dev uses http://localhost, so default off
    # unless explicitly enabled via env (set SECURE_COOKIES=1 in production).
    return os.environ.get("SECURE_COOKIES", "0") == "1"


# ----- Auth -----

@app.get("/api/auth/me")
def auth_me(request: Request):
    return {"authenticated": is_authenticated(request)}


@app.post("/api/auth/login")
def auth_login(body: LoginBody, response: Response):
    if not verify_password(body.password):
        raise HTTPException(status_code=401, detail="Incorrect password.")
    token = issue_session_token()
    response.set_cookie(
        key=COOKIE_NAME,
        value=token,
        max_age=SESSION_MAX_AGE,
        httponly=True,
        samesite="lax",
        secure=_cookie_secure(),
        path="/",
    )
    return {"authenticated": True}


@app.post("/api/auth/logout")
def auth_logout(response: Response):
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"authenticated": False}


# ----- Participants -----

@app.get("/api/participants", response_model=list[Participant])
def list_participants():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, name FROM participants ORDER BY id"
        ).fetchall()
        return [Participant(id=r["id"], name=r["name"]) for r in rows]


@app.post(
    "/api/participants",
    response_model=Participant,
    dependencies=[Depends(require_admin)],
)
def add_participant(body: ParticipantIn):
    with get_conn() as conn:
        has_days = conn.execute("SELECT COUNT(*) FROM days").fetchone()[0]
        if has_days:
            raise HTTPException(
                status_code=400,
                detail="Cannot modify participants after pairs have been generated.",
            )
        try:
            cur = conn.execute(
                "INSERT INTO participants (name) VALUES (?)", (body.name.strip(),)
            )
        except Exception:
            raise HTTPException(status_code=400, detail="Name must be unique.")
        return Participant(id=cur.lastrowid, name=body.name.strip())


@app.delete("/api/participants/{pid}", dependencies=[Depends(require_admin)])
def delete_participant(pid: int):
    with get_conn() as conn:
        has_days = conn.execute("SELECT COUNT(*) FROM days").fetchone()[0]
        if has_days:
            raise HTTPException(
                status_code=400,
                detail="Cannot modify participants after pairs have been generated.",
            )
        conn.execute("DELETE FROM participants WHERE id = ?", (pid,))
        return {"ok": True}


# ----- Days / pairs -----

@app.get("/api/days", response_model=list[Day])
def list_days():
    with get_conn() as conn:
        return _serialize_days(conn)


@app.get("/api/next-day")
def get_next_day():
    with get_conn() as conn:
        return {"next_day": _next_day_name(conn)}


@app.post(
    "/api/reset",
    dependencies=[Depends(require_admin)],
)
def reset_cycle():
    with get_conn() as conn:
        conn.execute("DELETE FROM pairs")
        conn.execute("DELETE FROM days")
        return {"ok": True}


@app.post(
    "/api/days/generate",
    response_model=Day,
    dependencies=[Depends(require_admin)],
)
def generate_next_day():
    with get_conn() as conn:
        day_name = _next_day_name(conn)
        if day_name is None:
            raise HTTPException(
                status_code=400,
                detail="All 4 days are already generated for this cycle.",
            )

        participant_ids = [
            r["id"]
            for r in conn.execute(
                "SELECT id FROM participants ORDER BY id"
            ).fetchall()
        ]
        if len(participant_ids) < 2:
            raise HTTPException(
                status_code=400, detail="Need at least 2 participants."
            )

        forbidden = _forbidden_pairs(conn)
        try:
            pairs, _sit_out = generate_pairs(participant_ids, forbidden)
        except ValueError as e:
            raise HTTPException(status_code=409, detail=str(e))

        cur = conn.execute(
            "INSERT INTO days (day_name, generated_at) VALUES (?, ?)",
            (day_name, datetime.utcnow().isoformat()),
        )
        day_id = cur.lastrowid
        conn.executemany(
            "INSERT INTO pairs (day_id, person_a_id, person_b_id) VALUES (?, ?, ?)",
            [(day_id, a, b) for a, b in pairs],
        )
        days = _serialize_days(conn)
        return next(d for d in days if d.id == day_id)


# ----- Static SPA (production) -----
# Mounted last so API routes take precedence. When running locally via Vite,
# STATIC_DIR won't exist and these mounts are skipped — Vite serves the SPA.

if STATIC_DIR.is_dir():
    assets_dir = STATIC_DIR / "assets"
    if assets_dir.is_dir():
        app.mount(
            "/assets", StaticFiles(directory=assets_dir), name="assets"
        )

    @app.get("/{full_path:path}", include_in_schema=False)
    def spa_fallback(full_path: str):
        # Let unknown API paths 404 rather than returning the SPA shell.
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404)
        target = STATIC_DIR / full_path
        if target.is_file():
            return FileResponse(target)
        index = STATIC_DIR / "index.html"
        if not index.is_file():
            raise HTTPException(status_code=404)
        return FileResponse(index)
