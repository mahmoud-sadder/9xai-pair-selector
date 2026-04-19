import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

DB_PATH = Path(
    os.environ.get("DB_PATH", str(Path(__file__).parent / "pair_selector.db"))
)

SEED_NAMES = [
    "Ahmad Hasasneh",
    "Mohammad Ali AlTamimi",
    "Hamze Maleh",
    "Qutibah Ananzeh",
    "Ahmad Al-Qalalwah",
    "Eman Shabaneh",
    "Ezz Aldeen Hamdan",
    "Karam Al Balasmeh",
    "Khaled Saleh",
    "Mahmoud Al-Sadder",
    "Nagham Alhoubani",
    "Abdullah Al Tamimi",
    "Salsabeel Al-Habaibeh",
    "Sewar AlRihani",
    "Shahed Al Zu'bi",
    "Yaman Obiedat",
    "Mahdi Anagreh",
    "Nizar Hazaymeh",
    "Abdelrahman Al Dmour",
    "Nmaa Hawari",
]

SCHEMA = """
CREATE TABLE IF NOT EXISTS participants (
    id   INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT    NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS days (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    day_name     TEXT    NOT NULL UNIQUE,
    generated_at TEXT    NOT NULL
);

CREATE TABLE IF NOT EXISTS pairs (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    day_id       INTEGER NOT NULL,
    person_a_id  INTEGER NOT NULL,
    person_b_id  INTEGER NOT NULL,
    FOREIGN KEY (day_id)      REFERENCES days(id)         ON DELETE CASCADE,
    FOREIGN KEY (person_a_id) REFERENCES participants(id),
    FOREIGN KEY (person_b_id) REFERENCES participants(id)
);

CREATE INDEX IF NOT EXISTS idx_pairs_day ON pairs(day_id);
"""


@contextmanager
def get_conn():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.executescript(SCHEMA)
        count = conn.execute("SELECT COUNT(*) FROM participants").fetchone()[0]
        if count == 0:
            conn.executemany(
                "INSERT INTO participants (name) VALUES (?)",
                [(name,) for name in SEED_NAMES],
            )
