from fastapi.testclient import TestClient

from app.database import init_db
from app.main import app
from app.rate_limiter import limiter
from app.signer import sign_webhook


def test_relayq_end_to_end_queue_rate_limiter_dlq_and_hmac(tmp_path, monkeypatch):
    monkeypatch.setenv("RELAYQ_DB_PATH", str(tmp_path / "relayq_test.db"))
    init_db()
    limiter.reset()

    with TestClient(app) as client:
        assert client.get("/health").status_code == 200

        # 1. Idempotent Enqueue check
        headers = {"Idempotency-Key": "idem-ord-1001"}
        first = client.post(
            "/api/jobs",
            headers=headers,
            json={"tenant_id": "acme-pro", "event_type": "order.paid", "simulate_mode": "healthy"},
        )
        assert first.status_code == 201
        job_id = first.json()["id"]

        replay = client.post(
            "/api/jobs",
            headers=headers,
            json={"tenant_id": "acme-pro", "event_type": "order.paid", "simulate_mode": "healthy"},
        )
        assert replay.status_code == 200
        assert replay.json()["idempotent_replay"] is True
        assert replay.json()["id"] == job_id

        # Drain healthy job
        tick = client.post("/api/worker/tick?force_due=true")
        assert tick.status_code == 200
        assert tick.json()["processed"][0]["status"] == "succeeded"

        # 2. Down job -> retries -> Dead-Letter Queue -> manual replay to succeeded
        down = client.post(
            "/api/jobs",
            json={"tenant_id": "acme-pro", "event_type": "webhook.sync", "max_retries": 2, "simulate_mode": "down"},
        )
        assert down.status_code == 201
        down_id = down.json()["id"]

        client.post("/api/worker/tick?force_due=true")
        client.post("/api/worker/tick?force_due=true")
        dlq_list = client.get("/api/jobs?status=dlq").json()["jobs"]
        assert any(j["id"] == down_id for j in dlq_list)

        replayed = client.post(f"/api/jobs/{down_id}/replay", json={"simulate_mode": "healthy"})
        assert replayed.status_code == 200
        assert replayed.json()["status"] == "pending"

        client.post("/api/worker/tick?force_due=true")
        succeeded = client.get("/api/jobs?status=succeeded").json()["jobs"]
        assert any(j["id"] == down_id for j in succeeded)

        # 3. Token Bucket Rate Limiter triggers HTTP 429 + Retry-After on burst
        statuses = []
        for _ in range(6):
            r = client.post("/api/jobs", json={"tenant_id": "free-tier", "event_type": "burst.ping"})
            statuses.append(r.status_code)
            if r.status_code == 429:
                assert int(r.headers["Retry-After"]) >= 1
        assert 429 in statuses

        # 4. HMAC Webhook signature verification
        raw_body = '{"event":"invoice.paid"}'
        sig = sign_webhook(raw_body)
        ok_res = client.post("/api/webhooks/verify", json={"raw_body": raw_body, "signature_header": sig}).json()
        assert ok_res["valid"] is True

        bad_res = client.post(
            "/api/webhooks/verify",
            json={"raw_body": '{"event":"tampered"}', "signature_header": sig},
        ).json()
        assert bad_res["valid"] is False

        metrics = client.get("/api/metrics").json()
        assert metrics["idempotent_replays"] >= 1
        assert metrics["rate_limit_hits"] >= 1
        assert metrics["dlq_replays"] >= 1
