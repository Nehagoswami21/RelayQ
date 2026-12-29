import os
import sqlite3
from contextlib import contextmanager

DEFAULT_DB = os.path.join(os.path.dirname(os.path.dirname(__file__)), "relayq.db")


def get_db_path() -> str:
    return os.getenv("RELAYQ_DB_PATH", DEFAULT_DB)


def init_db() -> None:
    db_path = get_db_path()
    os.makedirs(os.path.dirname(os.path.abspath(db_path)), exist_ok=True)
    with sqlite3.connect(db_path) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS jobs (
                id TEXT PRIMARY KEY,
                tenant_id TEXT NOT NULL,
                event_type TEXT NOT NULL,
                target_url TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                idempotency_key TEXT UNIQUE,
                priority INTEGER DEFAULT 5,
                status TEXT NOT NULL DEFAULT 'pending',
                attempts INTEGER DEFAULT 0,
                max_retries INTEGER DEFAULT 3,
                simulate_mode TEXT DEFAULT 'healthy',
                next_run_at REAL DEFAULT 0,
                backoff_ms INTEGER DEFAULT 0,
                last_status_code INTEGER DEFAULT 0,
                last_error TEXT DEFAULT '',
                signature_header TEXT DEFAULT '',
                attempt_log_json TEXT DEFAULT '[]',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP,
                updated_at TEXT DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS metrics_counters (
                key TEXT PRIMARY KEY,
                value INTEGER NOT NULL DEFAULT 0
            )
            """
        )
        for metric_key in ("rate_limit_hits", "idempotent_replays", "dlq_replays"):
            conn.execute(
                "INSERT OR IGNORE INTO metrics_counters (key, value) VALUES (?, 0)",
                (metric_key,),
            )
        conn.commit()


@contextmanager
def get_conn():
    conn = sqlite3.connect(get_db_path())
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()
