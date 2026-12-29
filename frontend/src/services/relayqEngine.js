const API_BASE = (import.meta.env?.VITE_API_URL || '').replace(/\/$/, '');
const STORAGE_KEY = 'relayq_state_v1';
export const DEFAULT_SECRET = 'whsec_relayq_demo_signing_key';

export const TENANT_POLICIES = {
  'acme-pro': { capacity: 12, refillPerSec: 2.0 },
  'billing-svc': { capacity: 8, refillPerSec: 1.5 },
  'free-tier': { capacity: 4, refillPerSec: 0.5 },
};

const DEMO_JOBS = [
  {
    id: 'job_84a10f92c1',
    tenant_id: 'acme-pro',
    event_type: 'invoice.paid',
    target_url: 'https://api.acme-corp.example/webhooks/billing',
    payload: { invoice_id: 'inv_9024', amount_cents: 14900, currency: 'USD' },
    idempotency_key: 'idem_inv_9024',
    priority: 1,
    status: 'succeeded',
    attempts: 1,
    max_retries: 3,
    simulate_mode: 'healthy',
    backoff_ms: 0,
    last_status_code: 200,
    last_error: '',
    signature_header: 't=1766998000,v1=demo9f12a8c4e5b2190f',
    attempt_log: [
      { attempt: 1, status_code: 200, error: '', signature: 't=1766998000,v1=demo9f12...', timestamp: '14:12:04' },
    ],
    created_at: '2026-12-29T14:12:00.000Z',
  },
  {
    id: 'job_71d38b11e4',
    tenant_id: 'billing-svc',
    event_type: 'subscription.renewed',
    target_url: 'https://ledger.internal.example/v2/hooks',
    payload: { tenant: 'acme-pro', plan: 'enterprise', seats: 25 },
    idempotency_key: 'idem_sub_4410',
    priority: 2,
    status: 'succeeded',
    attempts: 2,
    max_retries: 3,
    simulate_mode: 'flaky',
    backoff_ms: 0,
    last_status_code: 200,
    last_error: '',
    signature_header: 't=1766998120,v1=demo4c9a11e7b80193ff',
    attempt_log: [
      { attempt: 1, status_code: 503, error: '503 Service Unavailable (downstream timeout)', signature: 't=1766998118,v1=demo4c9a...', timestamp: '14:14:10' },
      { attempt: 2, status_code: 200, error: '', signature: 't=1766998120,v1=demo4c9a...', timestamp: '14:14:12' },
    ],
    created_at: '2026-12-29T14:14:08.000Z',
  },
  {
    id: 'job_63e09a44b2',
    tenant_id: 'billing-svc',
    event_type: 'payout.failed_alert',
    target_url: 'https://hooks.legacy-bank.example/notify',
    payload: { transfer_id: 'tr_5581', retry_eligible: true },
    idempotency_key: 'idem_pay_5581',
    priority: 1,
    status: 'dlq',
    attempts: 3,
    max_retries: 3,
    simulate_mode: 'down',
    backoff_ms: 0,
    last_status_code: 500,
    last_error: '500 Internal Server Error (downstream webhook rejected)',
    signature_header: 't=1766998250,v1=demo1188a7f6c309e2aa',
    attempt_log: [
      { attempt: 1, status_code: 500, error: '500 Internal Server Error', signature: 't=1766998245,v1=demo1188...', timestamp: '14:17:01' },
      { attempt: 2, status_code: 500, error: '500 Internal Server Error', signature: 't=1766998247,v1=demo1188...', timestamp: '14:17:03' },
      { attempt: 3, status_code: 500, error: '500 Internal Server Error (exhausted max_retries -> DLQ)', signature: 't=1766998250,v1=demo1188...', timestamp: '14:17:07' },
    ],
    created_at: '2026-12-29T14:17:00.000Z',
  },
  {
    id: 'job_55c12f89d0',
    tenant_id: 'free-tier',
    event_type: 'user.signup_welcome',
    target_url: 'https://mailer.sandbox.example/webhooks/email',
    payload: { user_id: 'usr_908', locale: 'en-US' },
    idempotency_key: null,
    priority: 5,
    status: 'retrying',
    attempts: 1,
    max_retries: 3,
    simulate_mode: 'flaky',
    backoff_ms: 580,
    last_status_code: 503,
    last_error: '503 Service Unavailable (downstream timeout)',
    signature_header: 't=1766998310,v1=demo77bc21a9e04111cc',
    attempt_log: [
      { attempt: 1, status_code: 503, error: '503 Service Unavailable (backoff 580ms + jitter)', signature: 't=1766998310,v1=demo77bc...', timestamp: '14:18:30' },
    ],
    created_at: '2026-12-29T14:18:28.000Z',
  },
  {
    id: 'job_49b01c77a3',
    tenant_id: 'acme-pro',
    event_type: 'audit.exported',
    target_url: 'https://siem.acme-corp.example/ingest',
    payload: { batch: 'daily_2026_12_29', rows: 420 },
    idempotency_key: 'idem_aud_420',
    priority: 4,
    status: 'pending',
    attempts: 0,
    max_retries: 3,
    simulate_mode: 'healthy',
    backoff_ms: 0,
    last_status_code: 0,
    last_error: '',
    signature_header: 't=1766998360,v1=demo55aa9012f38890ee',
    attempt_log: [],
    created_at: '2026-12-29T14:19:15.000Z',
  },
];

function createInitialState() {
  return {
    jobs: [...DEMO_JOBS],
    rate_limit_hits: 3,
    idempotent_replays: 2,
    dlq_replays: 1,
    buckets: Object.fromEntries(
      Object.entries(TENANT_POLICIES).map(([k, p]) => [
        k,
        { tokens: p.capacity, lastMs: Date.now() },
      ])
    ),
  };
}

function readLocalState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createInitialState();
      localStorage.setItem(STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    return JSON.parse(raw);
  } catch {
    return createInitialState();
  }
}

function writeLocalState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, jobs: state.jobs.slice(0, 80) }));
  } catch {
    // Ignore storage quota errors
  }
}

function consumeLocalToken(state, tenantId) {
  const policy = TENANT_POLICIES[tenantId] || { capacity: 6, refillPerSec: 1.0 };
  const nowMs = Date.now();
  const prev = state.buckets?.[tenantId] || { tokens: policy.capacity, lastMs: nowMs };
  const elapsedSec = Math.max(0, (nowMs - prev.lastMs) / 1000);
  let tokens = Math.min(policy.capacity, prev.tokens + elapsedSec * policy.refillPerSec);

  if (tokens >= 1) {
    tokens -= 1;
    state.buckets = { ...state.buckets, [tenantId]: { tokens, lastMs: nowMs } };
    return { allowed: true, remaining: Math.floor(tokens), retryAfter: 0 };
  }

  const retryAfter = Math.max(1, Math.ceil((1 - tokens) / policy.refillPerSec));
  state.buckets = { ...state.buckets, [tenantId]: { tokens, lastMs: nowMs } };
  return { allowed: false, remaining: 0, retryAfter };
}

function snapshotLocalBuckets(state) {
  const nowMs = Date.now();
  return Object.entries(TENANT_POLICIES).map(([tenant_id, policy]) => {
    const prev = state.buckets?.[tenant_id] || { tokens: policy.capacity, lastMs: nowMs };
    const elapsedSec = Math.max(0, (nowMs - prev.lastMs) / 1000);
    const current = Math.min(policy.capacity, prev.tokens + elapsedSec * policy.refillPerSec);
    return {
      tenant_id,
      tokens: Math.round(current * 10) / 10,
      capacity: policy.capacity,
      refill_per_sec: policy.refillPerSec,
    };
  });
}

async function computeHmacHex(secret, message) {
  if (typeof globalThis.crypto?.subtle?.importKey === 'function') {
    const enc = new TextEncoder();
    const key = await globalThis.crypto.subtle.importKey(
      'raw',
      enc.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sigBuf = await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(message));
    return Array.from(new Uint8Array(sigBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback for headless jsdom environments without crypto.subtle
  let hash = 2166136261;
  const combined = `${secret}:${message}`;
  for (let i = 0; i < combined.length; i++) {
    hash ^= combined.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0').repeat(8);
}

let backendReachableCache = null;
let healthPromise = null;

async function isBackendAvailable() {
  if (import.meta.env?.MODE === 'test' && !API_BASE) return false;
  if (backendReachableCache !== null) return backendReachableCache;
  if (healthPromise) return healthPromise;

  healthPromise = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 900);
      const res = await fetch(`${API_BASE}/health`, { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        backendReachableCache = false;
        return false;
      }
      const data = await res.json();
      backendReachableCache = data?.service === 'relayq-engine';
      return backendReachableCache;
    } catch {
      backendReachableCache = false;
      return false;
    } finally {
      healthPromise = null;
    }
  })();

  return healthPromise;
}

export const relayqApi = {
  async checkHealth() {
    const online = await isBackendAvailable();
    return online
      ? { connected: true, mode: 'FastAPI + Asyncio + SQLite' }
      : { connected: false, mode: 'Local Simulation Engine' };
  },

  async signWebhookPayload(rawBody, secret = DEFAULT_SECRET, timestamp = Math.floor(Date.now() / 1000)) {
    const digest = await computeHmacHex(secret, `${timestamp}.${rawBody}`);
    return `t=${timestamp},v1=${digest}`;
  },

  async verifyWebhookSignature(rawBody, signatureHeader, secret = DEFAULT_SECRET) {
    if (await isBackendAvailable()) {
      const res = await fetch(`${API_BASE}/api/webhooks/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ raw_body: rawBody, signature_header: signatureHeader, secret }),
      });
      if (res.ok) return await res.json();
    }

    const parts = Object.fromEntries(
      String(signatureHeader || '')
        .split(',')
        .filter((p) => p.includes('='))
        .map((p) => {
          const idx = p.indexOf('=');
          return [p.slice(0, idx).trim(), p.slice(idx + 1).trim()];
        })
    );
    const ts = Number(parts.t);
    const sig = parts.v1;
    if (!Number.isFinite(ts) || !sig) {
      return {
        valid: false,
        reason: 'Malformed X-RelayQ-Signature header (expected t=<ts>,v1=<hex>).',
      };
    }
    const nowTs = Math.floor(Date.now() / 1000);
    if (Math.abs(nowTs - ts) > 300) {
      return { valid: false, reason: 'Timestamp outside 300s anti-replay window.' };
    }
    const expected = await computeHmacHex(secret, `${ts}.${rawBody}`);
    if (expected === sig) {
      return { valid: true, reason: 'Signature verified (HMAC-SHA256 + anti-replay window valid).' };
    }
    return { valid: false, reason: 'Signature digest mismatch (payload tampered or secret incorrect).' };
  },

  async enqueueJob(payload) {
    const cleanIdem = (payload.idempotency_key || '').trim() || null;

    if (await isBackendAvailable()) {
      const res = await fetch(`${API_BASE}/api/jobs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(cleanIdem ? { 'Idempotency-Key': cleanIdem } : {}),
        },
        body: JSON.stringify({
          tenant_id: payload.tenant_id || 'acme-pro',
          event_type: payload.event_type || 'invoice.paid',
          target_url: payload.target_url || 'https://hooks.partner.internal/events',
          payload: payload.payload || {},
          idempotency_key: cleanIdem,
          priority: Number(payload.priority) || 5,
          max_retries: Number(payload.max_retries) || 3,
          simulate_mode: payload.simulate_mode || 'healthy',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 429) {
        const retryAfter = Number(res.headers.get('Retry-After') || 2);
        return { ok: false, status: 429, retryAfter, detail: data.detail };
      }
      if (!res.ok) {
        throw new Error(data.detail || `Enqueue failed (HTTP ${res.status})`);
      }
      return { ok: true, status: res.status, job: data };
    }

    const state = readLocalState();
    if (cleanIdem) {
      const existing = state.jobs.find((j) => j.idempotency_key === cleanIdem);
      if (existing) {
        state.idempotent_replays = (state.idempotent_replays || 0) + 1;
        writeLocalState(state);
        return { ok: true, status: 200, job: { ...existing, idempotent_replay: true } };
      }
    }

    const tenantId = payload.tenant_id || 'acme-pro';
    const tokenRes = consumeLocalToken(state, tenantId);
    if (!tokenRes.allowed) {
      state.rate_limit_hits = (state.rate_limit_hits || 0) + 1;
      writeLocalState(state);
      return {
        ok: false,
        status: 429,
        retryAfter: tokenRes.retryAfter,
        detail: `Rate limit exceeded for tenant '${tenantId}'. Retry after ${tokenRes.retryAfter}s.`,
      };
    }

    const rawBody = JSON.stringify(payload.payload || {});
    const sig = await this.signWebhookPayload(rawBody);
    const job = {
      id: `job_${Math.random().toString(16).slice(2, 12)}`,
      tenant_id: tenantId,
      event_type: payload.event_type || 'invoice.paid',
      target_url: payload.target_url || 'https://hooks.partner.internal/events',
      payload: payload.payload || {},
      idempotency_key: cleanIdem,
      priority: Number(payload.priority) || 5,
      status: 'pending',
      attempts: 0,
      max_retries: Number(payload.max_retries) || 3,
      simulate_mode: payload.simulate_mode || 'healthy',
      backoff_ms: 0,
      last_status_code: 0,
      last_error: '',
      signature_header: sig,
      attempt_log: [],
      created_at: new Date().toISOString(),
    };

    state.jobs = [job, ...state.jobs];
    writeLocalState(state);
    return {
      ok: true,
      status: 201,
      rateLimitRemaining: tokenRes.remaining,
      job: { ...job, idempotent_replay: false },
    };
  },

  async runWorkerTick() {
    if (await isBackendAvailable()) {
      const res = await fetch(`${API_BASE}/api/worker/tick?force_due=true`, { method: 'POST' });
      if (res.ok) return await res.json();
    }

    const state = readLocalState();
    const processed = [];
    const nowTime = new Date().toTimeString().slice(0, 8);

    state.jobs = state.jobs.map((job) => {
      if (job.status !== 'pending' && job.status !== 'retrying') return job;
      const nextAttempt = (job.attempts || 0) + 1;
      let statusCode = 200;
      let errMsg = '';
      if (job.simulate_mode === 'flaky' && nextAttempt === 1) {
        statusCode = 503;
        errMsg = '503 Service Unavailable (downstream timeout)';
      } else if (job.simulate_mode === 'timeout') {
        statusCode = 504;
        errMsg = '504 Gateway Timeout after 3000ms';
      } else if (job.simulate_mode === 'down') {
        statusCode = 500;
        errMsg = '500 Internal Server Error (downstream webhook rejected)';
      }

      let nextStatus = 'succeeded';
      let backoffMs = 0;
      if (statusCode >= 300) {
        if (nextAttempt >= (job.max_retries || 3)) {
          nextStatus = 'dlq';
        } else {
          nextStatus = 'retrying';
          const base = 250 * 2 ** (nextAttempt - 1);
          backoffMs = Math.min(8000, base + Math.floor(Math.random() * 140 + 40));
        }
      }

      const updated = {
        ...job,
        status: nextStatus,
        attempts: nextAttempt,
        backoff_ms: backoffMs,
        last_status_code: statusCode,
        last_error: errMsg,
        attempt_log: [
          ...(job.attempt_log || []),
          {
            attempt: nextAttempt,
            status_code: statusCode,
            error: errMsg,
            signature: `${(job.signature_header || 't=0,v1=sig').slice(0, 26)}...`,
            timestamp: nowTime,
          },
        ],
      };
      processed.push({ id: job.id, status: nextStatus, status_code: statusCode });
      return updated;
    });

    writeLocalState(state);
    return { processed_count: processed.length, processed };
  },

  async listJobs({ status = 'all', tenant_id = 'all', q = '' } = {}) {
    if (await isBackendAvailable()) {
      const qs = new URLSearchParams({ status, tenant_id, q });
      const res = await fetch(`${API_BASE}/api/jobs?${qs.toString()}`);
      if (res.ok) {
        const data = await res.json();
        return data.jobs || [];
      }
    }

    const state = readLocalState();
    const query = q.trim().toLowerCase();
    return state.jobs.filter((j) => {
      if (status !== 'all' && j.status !== status) return false;
      if (tenant_id !== 'all' && j.tenant_id !== tenant_id) return false;
      if (
        query &&
        !`${j.id} ${j.event_type} ${j.target_url}`.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  },

  async getMetrics() {
    if (await isBackendAvailable()) {
      const res = await fetch(`${API_BASE}/api/metrics`);
      if (res.ok) return await res.json();
    }

    const state = readLocalState();
    const counts = { pending: 0, retrying: 0, succeeded: 0, dlq: 0 };
    for (const j of state.jobs) {
      counts[j.status] = (counts[j.status] || 0) + 1;
    }
    const terminal = counts.succeeded + counts.dlq;
    const success_rate = terminal ? Math.round((counts.succeeded / terminal) * 1000) / 10 : 100.0;

    return {
      total_jobs: state.jobs.length,
      counts,
      success_rate,
      rate_limit_hits: state.rate_limit_hits || 0,
      idempotent_replays: state.idempotent_replays || 0,
      dlq_replays: state.dlq_replays || 0,
      buckets: snapshotLocalBuckets(state),
    };
  },

  async replayJob(jobId) {
    if (await isBackendAvailable()) {
      const res = await fetch(`${API_BASE}/api/jobs/${jobId}/replay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ simulate_mode: 'healthy' }),
      });
      if (res.ok) return await res.json();
    }

    const state = readLocalState();
    state.jobs = state.jobs.map((j) =>
      j.id === jobId
        ? {
            ...j,
            status: 'pending',
            attempts: 0,
            backoff_ms: 0,
            last_error: '',
            simulate_mode: 'healthy',
          }
        : j
    );
    state.dlq_replays = (state.dlq_replays || 0) + 1;
    writeLocalState(state);
  },

  async replayAllDlq() {
    if (await isBackendAvailable()) {
      const res = await fetch(`${API_BASE}/api/dlq/replay-all`, { method: 'POST' });
      if (res.ok) return await res.json();
    }

    const state = readLocalState();
    let count = 0;
    state.jobs = state.jobs.map((j) => {
      if (j.status !== 'dlq') return j;
      count += 1;
      return {
        ...j,
        status: 'pending',
        attempts: 0,
        backoff_ms: 0,
        last_error: '',
        simulate_mode: 'healthy',
      };
    });
    state.dlq_replays = (state.dlq_replays || 0) + count;
    writeLocalState(state);
    return { replayed: count };
  },

  async deleteJob(jobId) {
    if (await isBackendAvailable()) {
      await fetch(`${API_BASE}/api/jobs/${jobId}`, { method: 'DELETE' }).catch(() => {});
    }
    const state = readLocalState();
    state.jobs = state.jobs.filter((j) => j.id !== jobId);
    writeLocalState(state);
  },

  resetDemoData() {
    const fresh = createInitialState();
    writeLocalState(fresh);
    return fresh;
  },

  exportJobsCsv(jobs = []) {
    const header = ['Job ID', 'Tenant', 'Event Type', 'Target URL', 'Status', 'Attempts', 'HTTP Code', 'Idempotency Key', 'Created At'];
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = jobs.map((j) =>
      [j.id, j.tenant_id, j.event_type, j.target_url, j.status, j.attempts, j.last_status_code, j.idempotency_key || '', j.created_at]
        .map(esc)
        .join(',')
    );
    const blob = new Blob([[header.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'relayq-jobs-audit.csv';
    a.click();
    URL.revokeObjectURL(url);
  },
};
