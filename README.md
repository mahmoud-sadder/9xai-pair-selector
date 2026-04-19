# 9xai Pair Selector

Randomly pair 20 people across 4 days (Monday → Thursday) with **no repeated pairs** across the cycle. Local-only web app: Python/FastAPI + SQLite backend, React/Vite/TypeScript frontend.

See [BRD.md](BRD.md) for the full business requirements and design.

## Prerequisites

- **Python 3.11+** (tested with 3.11)
- **Node 18+**

## First-time setup

```bash
# Backend
cd backend
python3.11 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Frontend
cd ../frontend
npm install
```

## Running (two terminals)

**Terminal 1 — backend (port 8000):**
```bash
cd backend
.venv/bin/uvicorn main:app --port 8000 --reload
```

**Terminal 2 — frontend (port 5173):**
```bash
cd frontend
npm run dev
```

Open http://localhost:5173

The Vite dev server proxies `/api/*` to `http://localhost:8000`, so you only ever open the frontend URL.

## How to use it

1. First run auto-seeds 19 participants (from the image). Click **Edit** in the Participants section to add the 20th or adjust names **before** you start generating.
2. Monday morning: click **Generate pairs for Monday**. 9 or 10 pairs appear depending on the participant count (odd counts leave one person sitting out, and the sit-out rotates each day).
3. Tue/Wed/Thu: repeat. The button label auto-advances to the next day.
4. Each day's card stays visible with its pairs. Use **Regenerate** on a card to re-roll just that day while keeping the others' constraints. Use **Reset cycle** to clear everything and start over.

## Project layout

```
9xai-pair-selector/
├── BRD.md                     # business requirements
├── README.md                  # this file
├── backend/
│   ├── main.py                # FastAPI app + endpoints
│   ├── database.py            # SQLite init + seed data
│   ├── pairing.py             # randomized backtracking matcher
│   ├── requirements.txt
│   └── pair_selector.db       # (generated on first run)
└── frontend/
    ├── src/
    │   ├── App.tsx            # dashboard
    │   ├── api.ts             # typed fetch client
    │   ├── main.tsx
    │   └── index.css
    ├── index.html
    ├── vite.config.ts         # proxies /api to :8000
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── tsconfig.json
    └── package.json
```

## Notes

- **Database file** lives at `backend/pair_selector.db` and is created automatically on first run. Delete it to fully reset (participants + days + pairs).
- **Participants are locked** once the first day is generated. Reset the cycle to edit them.
- **CORS** is open for localhost convenience. This app is designed for local use; don't expose it publicly without tightening that.
