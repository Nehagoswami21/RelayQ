import asyncio
from contextlib import asynccontextmanager
import json
from typing import Optional
import uuid

from fastapi import FastAPI, Header, HTTPException, Response
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.database import get_conn, init_db
from app.rate_limiter import limiter
from app.signer import DEFAULT_WEBHOOK_SECRET, sign_webhook, verify_webhook
from app.worker import process_due_jobs


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    stop_event = asyncio.Event()

    async def worker_loop():
        while not stop_event.is_set():
            process_due_jobs(force_due=False)
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=1.0)
            except asyncio.TimeoutError:
                pass

    task = asyncio.create_task(worker_loop())
    try:
        yield
    finally:
        stop_event.set()
        task.cancel()


app = FastAPI(
    title="RelayQ — Distributed Task Queue, Rate Limiter & Webhook Engine",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class JobCreate(BaseModel):
    tenant_id: str = Field(default="acme-pro", min_length=1, max_length=64)
    event_type: str = Field(default="invoice.paid", min_length=1, max_length=64)
    target_url: str = Field(default="https://hooks.partner.internal/events")
    payload: dict = Field(default_factory=lambda: {"order_id": "ord_101", "amount_cents": 4900})
    idempotency_key: Optional[str] = Field(default=None)
    priority: int = Field(default=5, ge=1, le=10)
    max_retries: int = Field(default=3, ge=1, le=6)
    simulate_mode: str = Field(default="healthy")


class WebhookVerifyRequest(BaseModel):
    raw_body: str
    signature_header: str
    secret: str = Field(default=DEFAULT_WEBHOOK_SECRET)


class ReplayRequest(BaseModel):
    simulate_mode: str = Field(default="healthy")


def _serialize_job(row) -> dict:
    item = dict(row)
    item["payload"] = json.loads(item.pop("payload_json", "{}") or "{}")
    item["attempt_log"] = json.loads(item.pop("attempt_log_json", "[]") or "[]")
    return item


def _bump_counter(conn, key: str, delta: int = 1) -> None:
    conn.execute(
        "UPDATE metrics_counters SET value = value + ? WHERE key = ?",
        (delta, key),
    )


@app.get("/health")
def health():
    return {
        "status": "ok",
        "service": "relayq-engine",
        "version": app.version,
    }


@app.post("/api/jobs", status_code=201)
def enqueue_job(
    payload: JobCreate,
    response: Response,
    idempotency_key: Optional[str] = Header(default=None, alias="Idempotency-Key"),
):
    idem_key = (idempotency_key or payload.idempotency_key or "").strip() or None

    with get_conn() as conn:
        if idem_key:
            existing = conn.execute(
                "SELECT * FROM jobs WHERE idempotency_key = ?", (idem_key,)
            ).fetchone()
            if existing:
                _bump_counter(conn, "idempotent_replays", 1)
                conn.commit()
                response.status_code = 200
                return {
                    **_serialize_job(existing),
                    "idempotent_replay": True,
                }

    allowed, remaining, retry_after = limiter.consume(payload.tenant_id)
    if not allowed:
        with get_conn() as conn:
            _bump_counter(conn, "rate_limit_hits", 1)
            conn.commit()
        raise HTTPException(
            status_code=429,
            detail=f"Rate limit exceeded for tenant '{payload.tenant_id}'. Retry after {retry_after}s.",
            headers={
                "Retry-After": str(retry_after),
                "X-RateLimit-Remaining": "0",
            },
        )

    job_id = f"job_{uuid.uuid4().hex[:10]}"
    raw_body = json.dumps(payload.payload, separators=(",", ":"))
    sig = sign_webhook(raw_body)

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO jobs (
                id, tenant_id, event_type, target_url, payload_json,
                idempotency_key, priority, status, max_retries, simulate_mode, signature_header
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?)
            """,
            (
                job_id,
                payload.tenant_id,
                payload.event_type,
                payload.target_url,
                raw_body,
                idem_key,
                payload.priority,
                payload.max_retries,
                payload.simulate_mode,
                sig,
            ),
        )
        conn.commit()
        created = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()

    response.headers["X-RateLimit-Remaining"] = str(remaining)
    return {
        **_serialize_job(created),
        "idempotent_replay": False,
        "rate_limit_remaining": remaining,
    }


@app.post("/api/worker/tick")
def trigger_worker_tick(force_due: bool = True):
    processed = process_due_jobs(force_due=force_due)
    return {"processed_count": len(processed), "processed": processed}


@app.get("/api/jobs")
def list_jobs(status: str = "all", tenant_id: str = "all", q: str = ""):
    clauses = []
    params = []
    if status != "all":
        clauses.append("status = ?")
        params.append(status)
    if tenant_id != "all":
        clauses.append("tenant_id = ?")
        params.append(tenant_id)
    if q.strip():
        clauses.append("(id LIKE ? OR event_type LIKE ? OR target_url LIKE ?)")
        like = f"%{q.strip()}%"
        params.extend([like, like, like])

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    with get_conn() as conn:
        rows = conn.execute(
            f"SELECT * FROM jobs {where} ORDER BY created_at DESC, id DESC LIMIT 100",
            tuple(params),
        ).fetchall()
    return {"jobs": [_serialize_job(r) for r in rows]}


@app.post("/api/jobs/{job_id}/replay")
def replay_job(job_id: str, payload: Optional[ReplayRequest] = None):
    target_mode = payload.simulate_mode if payload else "healthy"
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Job not found")
        conn.execute(
            """
            UPDATE jobs
            SET status = 'pending',
                attempts = 0,
                next_run_at = 0,
                backoff_ms = 0,
                last_error = '',
                simulate_mode = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
            """,
            (target_mode, job_id),
        )
        _bump_counter(conn, "dlq_replays", 1)
        conn.commit()
        updated = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
    return _serialize_job(updated)


@app.post("/api/dlq/replay-all")
def replay_all_dlq():
    with get_conn() as conn:
        cur = conn.execute(
            """
            UPDATE jobs
            SET status = 'pending',
                attempts = 0,
                next_run_at = 0,
                backoff_ms = 0,
                last_error = '',
                simulate_mode = 'healthy',
                updated_at = CURRENT_TIMESTAMP
            WHERE status = 'dlq'
            """
        )
        count = cur.rowcount
        if count:
            _bump_counter(conn, "dlq_replays", count)
        conn.commit()
    return {"replayed": count}


@app.delete("/api/jobs/{job_id}", status_code=204)
def delete_job(job_id: str):
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM jobs WHERE id = ?", (job_id,))
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Job not found")


@app.get("/api/metrics")
def get_metrics():
    with get_conn() as conn:
        counts = {"pending": 0, "retrying": 0, "succeeded": 0, "dlq": 0}
        for row in conn.execute("SELECT status, COUNT(*) AS cnt FROM jobs GROUP BY status").fetchall():
            counts[row["status"]] = row["cnt"]
        counters = {
            r["key"]: r["value"]
            for r in conn.execute("SELECT key, value FROM metrics_counters").fetchall()
        }

    total = sum(counts.values())
    terminal = counts["succeeded"] + counts["dlq"]
    success_rate = round((counts["succeeded"] / terminal) * 100, 1) if terminal else 100.0

    return {
        "total_jobs": total,
        "counts": counts,
        "success_rate": success_rate,
        "rate_limit_hits": counters.get("rate_limit_hits", 0),
        "idempotent_replays": counters.get("idempotent_replays", 0),
        "dlq_replays": counters.get("dlq_replays", 0),
        "buckets": limiter.snapshot(),
    }


@app.post("/api/webhooks/verify")
def verify_signature(payload: WebhookVerifyRequest):
    valid, reason = verify_webhook(
        payload.raw_body,
        payload.signature_header,
        secret=payload.secret,
    )
    return {"valid": valid, "reason": reason}
