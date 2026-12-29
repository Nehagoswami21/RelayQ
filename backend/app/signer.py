import hashlib
import hmac
import time


DEFAULT_WEBHOOK_SECRET = "whsec_relayq_demo_signing_key"


def sign_webhook(raw_body: str, secret: str = DEFAULT_WEBHOOK_SECRET, timestamp: int | None = None) -> str:
    ts = int(timestamp if timestamp is not None else time.time())
    signed_payload = f"{ts}.{raw_body}".encode("utf-8")
    digest = hmac.new(secret.encode("utf-8"), signed_payload, hashlib.sha256).hexdigest()
    return f"t={ts},v1={digest}"


def verify_webhook(
    raw_body: str,
    signature_header: str,
    secret: str = DEFAULT_WEBHOOK_SECRET,
    tolerance_seconds: int = 300,
    now_ts: int | None = None,
) -> tuple[bool, str]:
    try:
        parts = dict(item.split("=", 1) for item in signature_header.split(",") if "=" in item)
        ts = int(parts["t"])
        sig = parts["v1"]
    except (ValueError, KeyError):
        return False, "Malformed X-RelayQ-Signature header (expected t=<ts>,v1=<hex>)."

    current = int(now_ts if now_ts is not None else time.time())
    if abs(current - ts) > tolerance_seconds:
        return False, f"Timestamp outside {tolerance_seconds}s replay window."

    expected_header = sign_webhook(raw_body, secret=secret, timestamp=ts)
    expected_sig = expected_header.split("v1=")[1]
    if hmac.compare_digest(sig, expected_sig):
        return True, "Signature verified (HMAC-SHA256 + replay window valid)."
    return False, "Signature digest mismatch (payload modified or wrong secret)."
