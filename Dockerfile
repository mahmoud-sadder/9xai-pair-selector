# syntax=docker/dockerfile:1.7

# ---------- Stage 1: build the React SPA ----------
FROM node:20-alpine AS frontend
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
ARG VITE_REPO_URL=""
ENV VITE_REPO_URL=${VITE_REPO_URL}
RUN npm run build

# ---------- Stage 2: Python backend that also serves the built SPA ----------
FROM python:3.11-slim AS runtime
WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8080 \
    SECURE_COOKIES=1 \
    DB_PATH=/data/pair_selector.db

COPY backend/requirements.txt ./
RUN pip install -r requirements.txt

COPY backend/ ./
COPY --from=frontend /app/dist /app/static

RUN mkdir -p /data

EXPOSE 8080

CMD ["sh", "-c", "uvicorn main:app --host 0.0.0.0 --port ${PORT}"]
