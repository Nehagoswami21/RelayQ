import json
import random
import time

from app.database import get_conn
from app.signer import sign_webhook


def compute_backoff_ms(attempt: int, base_ms: int = 250, cap_ms: int = 8000) -> int:
    exp = min(cap_ms, base_ms * (2 ** max(0, attempt - 1)))
    jitter = random.randint(25, max(50, int(exp * 0.35)))
    return min(cap_ms, exp + jitter)


def _simulate_delivery(simulate_mode: str, attempt: int) -> tuple[int, str]:
    if simulate_mode == "healthy":
        return 200, ""
    if simulate_mode == "flaky":
        if attempt == 1:
            return 503, "503 Service Unavailable (downstream timeout)"
        return 200, ""
    if simulate_mode == "timeout":
        return 504, "504 Gateway Timeout after 3000ms"
    return 500, "500 Internal Server Error (downstream webhook rejected)"


def process_due_jobs(force_due: bool = False) -> list[dict]:
    now = time.time()
    processed = []

    with get_conn() as conn:
        query = (
            "SELECT * FROM jobs WHERE status IN ('pending', 'retrying') ORDER BY priority ASC, created_at ASC"
            if force_due
            else "SELECT * FROM jobs WHERE status IN ('pending', 'retrying') AND next_run_at <= ? ORDER BY priority ASC, created_at ASC"
        )
        rows = conn.execute(query, () if force_due else (now,)).fetchall()

        for row in rows:
            next_attempt = int(row["attempts"]) + 1
            sig_header = sign_webhook(row["payload_json"])
            status_code, err_msg = _simulate_delivery(row["simulate_mode"], next_attempt)

            logs = json.loads(row["attempt_log_json"] or "[]")
            logs.append(
                {
                    "attempt": next_attempt,
                    "status_code": status_code,
                    "error": err_msg,
                    "signature": sig_header[:28] + "...",
                    "timestamp": time.strftime("%H:%M:%S"),
                }
            )

            if 200 <= status_code < 300:
                new_status = "succeeded"
                next_run = 0.0
                backoff_ms = 0
            elif next_attempt >= int(row["max_retries"]):
                new_status = "dlq"
                next_run = 0.0
                backoff_ms = 0
            else:
                new_status = "retrying"
                backoff_ms = compute_backoff_ms(next_attempt)
                next_run = now + (backoff_ms / 1000.0)

            conn.execute(
                """
                UPDATE jobs
                SET status = ?,
                    attempts = ?,
                    next_run_at = ?,
                    backoff_ms = ?,
                    last_status_code = ?,
                    last_error = ?,
                    signature_header = ?,
                    attempt_log_json = ?,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
                """,
                (
                    new_status,
                    next_attempt,
                    next_run,
                    backoff_ms,
                    status_code,
                    err_msg,
                    sig_header,
                    json.dumps(logs),
                    row["id"],
                ),
            )
            processed.append(
                {
                    "id": row["id"],
                    "status": new_status,
                    "attempt": next_attempt,
                    "status_code": status_code,
                    "backoff_ms": backoff_ms,
                }
            )
        conn.commit()

    return processed
