# 9xai Pair Selector

Randomly pair 20 people across 4 days (Monday → Thursday) with **no repeated pairs** across the cycle.

- Public read-only dashboard — anyone can see the pairs.
- `/admin` route — password-protected page where the facilitator generates each day's pairs.
- Fully open source so anyone can verify there is no bias in the draw.

Live at **https://pair-selector-1040070408206.us-central1.run.app**.

See [BRD.md](BRD.md) for the full business requirements and design.

## Stack

- **Backend:** Python 3.11 · FastAPI · SQLite (stdlib `sqlite3`)
- **Frontend:** React 18 · Vite · TypeScript · Tailwind CSS
- **Auth:** password + signed cookie session (`itsdangerous`)
- **Container:** multi-stage Dockerfile, single-image deploy
- **Host:** Google Cloud Run (us-central1)
- **Persistence:** SQLite file mounted from a Cloud Storage bucket (Cloud Run gen2 volume mount)

## Run locally

### Prerequisites
- Python 3.11+
- Node 18+

### Setup
```bash
# Backend
cd backend
python3.11 -m venv .venv
.venv/bin/pip install -r requirements.txt

# Frontend
cd ../frontend
npm install
```

### Environment
Copy `.env.example` → `.env` and fill in:
- `SESSION_SECRET` — random string used to sign cookies
- `ADMIN_PASSWORD` — password for `/admin`

### Run (two terminals)
```bash
# Terminal 1 — backend on :8000
cd backend
export $(grep -v '^#' ../.env | xargs)
.venv/bin/uvicorn main:app --port 8000 --reload

# Terminal 2 — frontend on :5173
cd frontend
npm run dev
```
Open http://localhost:5173 for the public view, or http://localhost:5173/admin to sign in.

## Deploy (Google Cloud Run)

The repo's Dockerfile builds both the frontend and the backend into one image; the backend serves the API at `/api/*` and the built SPA at `/`.

### One-time setup
```bash
gcloud config set project YOUR_PROJECT

# Enable APIs
gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com storage.googleapis.com

# GCS bucket for persisting the SQLite file
BUCKET=pair-selector-db-YOUR_UNIQUE_SUFFIX
gcloud storage buckets create gs://$BUCKET \
  --location=us-central1 \
  --uniform-bucket-level-access \
  --public-access-prevention

# Grant Cloud Run's default compute SA read/write on the bucket
PROJECT_NUMBER=$(gcloud projects describe $(gcloud config get-value project) --format='value(projectNumber)')
gcloud storage buckets add-iam-policy-binding gs://$BUCKET \
  --member=serviceAccount:${PROJECT_NUMBER}-compute@developer.gserviceaccount.com \
  --role=roles/storage.objectUser
```

### Deploy
```bash
SESSION_SECRET=$(python3 -c 'import secrets; print(secrets.token_urlsafe(48))')

gcloud run deploy pair-selector \
  --source . \
  --region=us-central1 \
  --execution-environment=gen2 \
  --allow-unauthenticated \
  --min-instances=0 \
  --max-instances=1 \
  --memory=512Mi --cpu=1 \
  --port=8080 \
  --add-volume=name=db,type=cloud-storage,bucket=$BUCKET \
  --add-volume-mount=volume=db,mount-path=/data \
  --set-env-vars="^|^ADMIN_PASSWORD=YOUR_PASSWORD|SESSION_SECRET=$SESSION_SECRET|SECURE_COOKIES=1|DB_PATH=/data/pair_selector.db"
```

Notes on this deploy shape:
- `min-instances=0` → zero idle cost. Cold starts are a few seconds on first request of the day.
- `max-instances=1` → only one writer to the SQLite file at a time (required for correctness, since SQLite over gcsfuse doesn't handle concurrent writes well).
- `--add-volume + --add-volume-mount` → the SQLite file lives in the GCS bucket, so it survives container recycles at no extra compute cost. Storage cost for a ~32 KB file is effectively $0.

### Rotating secrets
```bash
gcloud run services update pair-selector --region=us-central1 \
  --update-env-vars="ADMIN_PASSWORD=NEW_PASSWORD"
```

## Project layout

```
.
├── BRD.md                     # business requirements
├── Dockerfile                 # multi-stage: node build → python runtime
├── README.md
├── .env.example
├── backend/
│   ├── main.py                # FastAPI app + API + auth + static SPA
│   ├── auth.py                # password + signed-cookie session
│   ├── database.py            # SQLite init + seed names
│   ├── pairing.py             # randomized backtracking matcher
│   └── requirements.txt
└── frontend/
    ├── src/
    │   ├── App.tsx            # tiny path-based router
    │   ├── Dashboard.tsx      # public view + admin controls
    │   ├── Admin.tsx          # login page
    │   ├── api.ts             # typed fetch client
    │   ├── main.tsx
    │   └── index.css
    ├── index.html
    ├── vite.config.ts
    ├── tailwind.config.js
    ├── postcss.config.js
    ├── tsconfig.json
    └── package.json
```

## How the matcher works

File: [backend/pairing.py](backend/pairing.py).

1. Load every pair that has been drawn in this cycle into a set of "forbidden" pairs.
2. Shuffle the participant list.
3. If the count is odd, pop one participant — they sit out today.
4. Recurse: take the first unmatched participant, try each remaining candidate in random order, skip anyone in the forbidden set, recurse on success, backtrack on dead-end.
5. If no perfect matching exists, surface an error (never silently ships duplicates).

For 20 participants over 4 days we use 40 of the C(20,2) = 190 possible pairs, so a valid matching always exists and is found near-instantly.
