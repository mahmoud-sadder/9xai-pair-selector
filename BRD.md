# Business Requirements Document — 9xai Pair Selector

**Version:** 1.0
**Date:** 2026-04-19
**Owner:** Mahmoud Al-Sadder

---

## 1. Overview

A small web application that generates random pairings from a fixed roster of ~20 participants across **4 consecutive working days (Monday → Thursday)**. Each day produces 10 unique pairs. Across the 4-day run, **no pair of people may be paired together more than once**.

## 2. Goals

- Run once per day, click a button, get the day's 10 pairs.
- Guarantee no repeated pair across the 4-day cycle.
- Persist history in a local SQLite database so the app remembers previous days' pairings.
- Simple, clean dashboard — one page, no login.

## 3. Non-Goals

- Multi-user / authentication.
- Deployment to cloud / remote server (runs locally).
- Notifications, email, calendar integration.
- More than 4 days per cycle (a "Reset" clears history to start a new cycle).

## 4. Users

Single user (the facilitator — Mahmoud). Runs the app locally each morning Mon–Thu to get the day's pairings.

## 5. Participants (seed data)

The image provided lists **19 names** (numbered 1–19, with #12 shown at the bottom). Since the requirement states 20 people / 10 pairs, the app allows adding/editing participants so the 20th can be added before the first run.

Seed list:

| # | Name |
|---|---|
| 1 | Ahmad Hasasneh |
| 2 | Mohammad Ali AlTamimi |
| 3 | Hamze Maleh |
| 4 | Qutibah Ananzeh |
| 5 | Ahmad Al-Qalalwah |
| 6 | Eman Shabaneh |
| 7 | Ezz Aldeen Hamdan |
| 8 | Karam Al Balasmeh |
| 9 | Khaled Saleh |
| 10 | Mahmoud Al-Sadder |
| 11 | Nagham Alhoubani |
| 12 | Abdullah Al Tamimi |
| 13 | Salsabeel Al-Habaibeh |
| 14 | Sewar AlRihani |
| 15 | Shahed Al Zu'bi |
| 16 | Yaman Obiedat |
| 17 | Mahdi Anagreh |
| 18 | Nizar Hazaymeh |
| 19 | Abdelrahman Al Dmour |

If the roster is odd on generation day, the app pairs N−1 participants and marks the last one as "sitting out" for that day (rotated automatically so no one sits out twice).

## 6. Functional Requirements

### FR-1 — View participants
Dashboard shows the full roster.

### FR-2 — Add / remove / rename participants
Only allowed when no pairings have been generated yet (to avoid breaking historical data). A clear warning explains this.

### FR-3 — Generate today's pairs
One button: **"Generate pairs for [Monday | Tuesday | Wednesday | Thursday]"**. The label advances automatically based on what has already been generated. Clicking it:
1. Reads all past pairings from the DB.
2. Produces a random perfect matching where every pair is new (never seen before).
3. Persists the day + its 10 pairs.
4. Shows the result.

### FR-4 — View past days
All previously generated days stay visible on the dashboard (collapsible cards), each listing its 10 pairs.

### FR-5 — Regenerate a day
A "Regenerate" button on each day's card re-rolls that day only (deletes its old pairs, keeps the others in history, generates fresh ones respecting the remaining constraints).

### FR-6 — Reset cycle
A "Reset all" button (with confirmation) clears all days and pairs to start a new 4-day cycle from scratch. Participants are preserved.

## 7. Non-Functional Requirements

- **Local-first:** runs on localhost, no internet required after install.
- **Persistence:** SQLite file next to the backend.
- **Responsiveness:** works on laptop screen; mobile-friendly is a nice-to-have.
- **Performance:** pairing generation < 1 s for 20 people × 4 days (trivial scale — C(20,2) = 190 possible pairs, 4 days uses only 40).
- **Clarity:** pairs shown as clean cards with both names, numbered 1–10.

## 8. Technical Design

### Stack
- **Backend:** Python 3 · FastAPI · SQLite (stdlib `sqlite3`, no ORM).
- **Frontend:** React 18 · Vite · TypeScript · Tailwind CSS.
- **Dev servers:** backend on `:8000`, frontend on `:5173` with Vite proxy to `/api`.

### Database schema
```sql
CREATE TABLE participants (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT    NOT NULL UNIQUE
);

CREATE TABLE days (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  day_name     TEXT    NOT NULL UNIQUE,    -- Monday | Tuesday | Wednesday | Thursday
  generated_at TEXT    NOT NULL
);

CREATE TABLE pairs (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  day_id       INTEGER NOT NULL,
  person_a_id  INTEGER NOT NULL,
  person_b_id  INTEGER NOT NULL,
  FOREIGN KEY (day_id)      REFERENCES days(id)         ON DELETE CASCADE,
  FOREIGN KEY (person_a_id) REFERENCES participants(id),
  FOREIGN KEY (person_b_id) REFERENCES participants(id)
);
CREATE INDEX idx_pairs_day ON pairs(day_id);
```

### Pairing algorithm
Randomized backtracking perfect-matching:

1. Load past pairs into a set of `frozenset({a_id, b_id})` (forbidden pairs).
2. Shuffle participant list.
3. Recurse: pick the first unmatched person; try each still-unmatched candidate in random order; skip any candidate in the forbidden set; on success, recurse; on dead-end, backtrack.
4. If the search exhausts with no solution, surface a clear error ("No valid pairing possible — reset cycle").

Scale safety: for N=20 across 4 days we use 40 of 190 possible pairs, so backtracking finds a solution near-instantly.

### API
| Method | Path | Purpose |
|---|---|---|
| GET    | `/api/participants`       | List participants |
| POST   | `/api/participants`       | Add participant (body: `{name}`) |
| DELETE | `/api/participants/:id`   | Remove participant |
| GET    | `/api/days`               | List all days with their pairs |
| POST   | `/api/days/generate`      | Generate next day's pairs |
| POST   | `/api/days/:id/regenerate`| Regenerate one day |
| DELETE | `/api/reset`              | Clear all days + pairs (keep participants) |

### UI layout (single dashboard)
```
┌─────────────────────────────────────────────────┐
│  9xai Pair Selector                 [Reset all] │
├─────────────────────────────────────────────────┤
│  Participants (19)         [+ Add] [edit mode]  │
│  [chip] [chip] [chip] ...                       │
├─────────────────────────────────────────────────┤
│  [ Generate pairs for Monday ]  (primary CTA)   │
├─────────────────────────────────────────────────┤
│  ▸ Monday    (10 pairs)           [Regenerate]  │
│  ▸ Tuesday   (10 pairs)           [Regenerate]  │
│  ▾ Wednesday (10 pairs)           [Regenerate]  │
│      1.  Ahmad Hasasneh  ↔  Sewar AlRihani      │
│      2.  ...                                    │
│  (Thursday not yet generated)                   │
└─────────────────────────────────────────────────┘
```

## 9. Acceptance criteria

- [ ] Fresh install seeds 19 participants; user can add a 20th.
- [ ] Clicking "Generate" four times (Mon → Thu) produces 40 total pairs with **zero duplicates**.
- [ ] Past days stay visible across browser refreshes (SQLite persistence).
- [ ] "Regenerate" on Monday respects Tuesday+Wednesday+Thursday pairs when re-rolling.
- [ ] "Reset all" clears days/pairs but keeps participants.
- [ ] UI loads in < 1s on localhost; generation completes in < 1s.

## 10. Out of scope (future ideas)

- Theme/color customization.
- Export pairs as CSV / image.
- Track attendance (who actually met).
- More than 4 days (round-robin scheduling for longer cycles).
