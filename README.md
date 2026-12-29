# RelayQ — Distributed Task Queue, Rate Limiter & Webhook Reliability Engine

> Production-style backend & observability workbench implementing idempotent job queuing, multi-tenant token-bucket rate limiting (`HTTP 429` + `Retry-After`), async worker retries with exponential backoff + jitter, Dead-Letter Queue (DLQ) replay, and constant-time HMAC-SHA256 webhook signing.

**Live Demo:** https://nehagoswami21.github.io/RelayQ/

---

## Architecture Highlights

- **Idempotency-Key Deduplication:** Duplicate `POST /api/jobs` requests sharing an `Idempotency-Key` return the cached job cleanly (`HTTP 200`, `idempotent_replay: true`) without creating duplicate writes.
- **Multi-Tenant Token-Bucket Rate Limiter:** Thread-safe token buckets (`acme-pro`, `billing-svc`, `free-tier`) enforce per-tenant burst capacity and refill rates, emitting `HTTP 429 Too Many Requests` with `Retry-After` and `X-RateLimit-Remaining` headers.
- **Async Backoff + Jitter Worker & Dead-Letter Queue (DLQ):** Background `asyncio` worker processes pending/retrying jobs (`base * 2^attempt + jitter`), captures timestamped HTTP attempt traces, isolates exhausted failures into DLQ, and exposes 1-click single & bulk replay.
- **HMAC-SHA256 Webhook Security & Replay Guard:** Signs outbound payloads (`X-RelayQ-Signature: t=<unix>,v1=<hex>`) and verifies payloads with a `300s` timestamp tolerance window.
- **Dual-Mode Ops Control Plane:** React + Vite dashboard connects to FastAPI + SQLite (`backend/`) or runs standalone on GitHub Pages with an interactive Chaos & Rate-Limit simulation engine.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Backend | Python 3.11, FastAPI `0.115.0`, Asyncio Worker, SQLite, Pydantic v2, `hmac`/`hashlib` |
| Frontend | React 18, Vite 5, Tailwind CSS, Lucide Icons, Web Crypto API, Custom SVG Charts |
| Testing & CI | `pytest`, `httpx`, `Vitest`, `@testing-library/react`, `ESLint`, GitHub Actions + Pages |
| Containers | Docker & `docker-compose.yml` |

---

## Quick Start

```bash
# Backend (FastAPI + Asyncio Worker + SQLite)
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000

# Frontend (React Ops Control Plane)
cd frontend
npm install
npm run dev
```
