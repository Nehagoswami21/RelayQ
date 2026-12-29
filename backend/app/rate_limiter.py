import math
import threading
import time
from dataclasses import dataclass


@dataclass
class TenantPolicy:
    capacity: int
    refill_per_sec: float


TENANT_POLICIES: dict[str, TenantPolicy] = {
    "acme-pro": TenantPolicy(capacity=12, refill_per_sec=2.0),
    "billing-svc": TenantPolicy(capacity=8, refill_per_sec=1.5),
    "free-tier": TenantPolicy(capacity=4, refill_per_sec=0.5),
}


class TokenBucketLimiter:
    """Thread-safe multi-tenant token bucket rate limiter."""

    def __init__(self):
        self._lock = threading.Lock()
        self._buckets: dict[str, dict[str, float]] = {}

    def _get_policy(self, tenant_id: str) -> TenantPolicy:
        return TENANT_POLICIES.get(tenant_id, TenantPolicy(capacity=6, refill_per_sec=1.0))

    def consume(self, tenant_id: str, tokens: float = 1.0) -> tuple[bool, int, int]:
        """Attempt to consume tokens. Returns (allowed, remaining_int, retry_after_sec)."""
        now = time.monotonic()
        policy = self._get_policy(tenant_id)

        with self._lock:
            state = self._buckets.get(tenant_id)
            if state is None:
                state = {"tokens": float(policy.capacity), "last": now}
            else:
                elapsed = max(0.0, now - state["last"])
                state["tokens"] = min(float(policy.capacity), state["tokens"] + elapsed * policy.refill_per_sec)
                state["last"] = now

            if state["tokens"] >= tokens:
                state["tokens"] -= tokens
                self._buckets[tenant_id] = state
                return True, int(math.floor(state["tokens"])), 0

            deficit = tokens - state["tokens"]
            retry_after = max(1, int(math.ceil(deficit / policy.refill_per_sec)))
            self._buckets[tenant_id] = state
            return False, 0, retry_after

    def snapshot(self) -> list[dict]:
        now = time.monotonic()
        result = []
        with self._lock:
            for tenant_id, policy in TENANT_POLICIES.items():
                state = self._buckets.get(tenant_id)
                if state is None:
                    current = float(policy.capacity)
                else:
                    elapsed = max(0.0, now - state["last"])
                    current = min(float(policy.capacity), state["tokens"] + elapsed * policy.refill_per_sec)
                result.append(
                    {
                        "tenant_id": tenant_id,
                        "tokens": round(current, 1),
                        "capacity": policy.capacity,
                        "refill_per_sec": policy.refill_per_sec,
                    }
                )
        return result

    def reset(self) -> None:
        with self._lock:
            self._buckets.clear()


limiter = TokenBucketLimiter()
