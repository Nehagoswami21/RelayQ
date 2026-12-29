import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Flame, KeyRound, Send, ShieldAlert } from 'lucide-react';
import { TENANT_POLICIES } from '../services/relayqEngine';

export default function EnqueueLabView({ onEnqueue, onFireRateBurst, onGoDlq }) {
  const [tenantId, setTenantId] = useState('acme-pro');
  const [eventType, setEventType] = useState('invoice.paid');
  const [targetUrl, setTargetUrl] = useState('https://api.partner.example/webhooks');
  const [idempotencyKey, setIdempotencyKey] = useState('idem-demo-2026');
  const [maxRetries, setMaxRetries] = useState(3);
  const [simulateMode, setSimulateMode] = useState('flaky');
  const [payloadText, setPayloadText] = useState('{\n  "invoice_id": "inv_9912",\n  "amount_cents": 8500\n}');

  const [dispatching, setDispatching] = useState(false);
  const [bursting, setBursting] = useState(false);
  const [logs, setLogs] = useState([]);
  const [jsonError, setJsonError] = useState('');

  const handleDispatch = async () => {
    setJsonError('');
    let parsedPayload;
    try {
      parsedPayload = JSON.parse(payloadText || '{}');
    } catch {
      setJsonError('Payload must be valid JSON.');
      return;
    }

    setDispatching(true);
    try {
      const res = await onEnqueue({
        tenant_id: tenantId,
        event_type: eventType,
        target_url: targetUrl,
        payload: parsedPayload,
        idempotency_key: idempotencyKey,
        max_retries: maxRetries,
        simulate_mode: simulateMode,
      });

      if (res.status === 429) {
        setLogs((prev) => [
          {
            code: 429,
            tone: 'warn',
            msg: `HTTP 429 Too Many Requests (${tenantId}) · Retry-After: ${res.retryAfter}s`,
          },
          ...prev.slice(0, 9),
        ]);
      } else {
        setLogs((prev) => [
          {
            code: res.status,
            tone: res.job?.idempotent_replay ? 'info' : 'ok',
            msg: res.job?.idempotent_replay
              ? `HTTP 200 Idempotent Replay — returned cached ${res.job.id} (no duplicate job created)`
              : `HTTP 201 Enqueued ${res.job.id} (${res.job.simulate_mode}) · ${res.rateLimitRemaining ?? '?'} tokens remaining`,
          },
          ...prev.slice(0, 9),
        ]);
      }
    } finally {
      setDispatching(false);
    }
  };

  const handleBurst = async () => {
    setBursting(true);
    try {
      const results = await onFireRateBurst('free-tier', 7);
      const formatted = results.map((r, i) => ({
        code: r.status,
        tone: r.status === 429 ? 'warn' : 'ok',
        msg:
          r.status === 429
            ? `Burst #${i + 1}: HTTP 429 Throttled (free-tier) · Retry-After: ${r.retryAfter}s`
            : `Burst #${i + 1}: HTTP 201 Accepted (${r.job?.id})`,
      }));
      setLogs((prev) => [...formatted.reverse(), ...prev].slice(0, 12));
    } finally {
      setBursting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Enqueue &amp; Chaos Simulation Lab</h1>
          <p className="mt-1 text-xs text-slate-400">
            Test Idempotency-Key deduplication, downstream 503/500 failure backoff, and per-tenant HTTP 429 rate-limit bursts.
          </p>
        </div>
        <button
          type="button"
          onClick={handleBurst}
          disabled={bursting}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-rose-500/20 transition hover:brightness-110 disabled:opacity-60"
        >
          <Flame className="h-3.5 w-3.5" />
          <span>{bursting ? 'Firing Burst...' : 'Fire 7x Free-Tier Burst (Test 429)'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="spatial-glass space-y-4 rounded-2xl p-6 lg:col-span-7">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Tenant Policy</span>
              <select
                value={tenantId}
                onChange={(e) => setTenantId(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-xs text-white outline-none focus:border-sky-400/60"
              >
                {Object.entries(TENANT_POLICIES).map(([id, p]) => (
                  <option key={id} value={id}>
                    {id} ({p.capacity} cap / {p.refillPerSec}/s)
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Event Type</span>
              <input
                type="text"
                value={eventType}
                onChange={(e) => setEventType(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-xs text-white outline-none focus:border-sky-400/60"
              />
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Webhook Target URL</span>
            <input
              type="text"
              value={targetUrl}
              onChange={(e) => setTargetUrl(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 font-mono text-xs text-sky-200 outline-none focus:border-sky-400/60"
            />
          </label>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
                <KeyRound className="h-3.5 w-3.5 text-sky-400" />
                Idempotency-Key (Optional)
              </span>
              <input
                type="text"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                placeholder="Re-sending same key returns cached job"
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 font-mono text-xs text-white outline-none focus:border-sky-400/60"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">Max Retries Before DLQ</span>
              <select
                value={maxRetries}
                onChange={(e) => setMaxRetries(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-xs text-white outline-none focus:border-sky-400/60"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n} attempts
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Downstream Endpoint Behavior</span>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { id: 'healthy', label: 'Healthy (200)' },
                { id: 'flaky', label: 'Flaky (503 -> 200)' },
                { id: 'down', label: 'Down (500 -> DLQ)' },
                { id: 'timeout', label: 'Timeout (504 -> DLQ)' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setSimulateMode(m.id)}
                  className={`rounded-xl border px-2.5 py-2 text-xs font-medium transition ${
                    simulateMode === m.id
                      ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                      : 'border-white/10 bg-white/[0.04] text-slate-400 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">JSON Payload</span>
            <textarea
              rows={4}
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#070b13] p-3 font-mono text-xs text-sky-100 outline-none focus:border-sky-400/60"
            />
          </label>
          {jsonError && <p className="text-xs text-rose-300">{jsonError}</p>}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <button
              type="button"
              onClick={onGoDlq}
              className="text-xs font-medium text-sky-400 hover:text-sky-300"
            >
              Inspect Queue &amp; DLQ →
            </button>
            <button
              type="button"
              onClick={handleDispatch}
              disabled={dispatching}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-lg shadow-sky-500/25 transition hover:brightness-110 disabled:opacity-60"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{dispatching ? 'Enqueuing...' : 'Enqueue Webhook Job'}</span>
            </button>
          </div>
        </section>

        <aside className="spatial-glass flex flex-col space-y-4 rounded-2xl p-6 lg:col-span-5">
          <div>
            <h2 className="text-sm font-semibold text-white">Live Gateway Response Stream</h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Click Enqueue twice with the same Idempotency-Key to test deduplication, or click Fire 7x Burst to trigger HTTP 429.
            </p>
          </div>

          {logs.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-white/10 p-6 text-center text-xs text-slate-400">
              No requests dispatched from this tab yet. Enqueue a job or trigger a rate-limit burst!
            </div>
          ) : (
            <div className="space-y-2">
              {logs.map((entry, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs ${
                    entry.tone === 'warn'
                      ? 'border-rose-400/35 bg-rose-500/15 text-rose-100'
                      : entry.tone === 'info'
                        ? 'border-amber-400/35 bg-amber-500/15 text-amber-100'
                        : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100'
                  }`}
                >
                  {entry.tone === 'warn' ? (
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                  ) : entry.tone === 'info' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  ) : (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  )}
                  <span className="font-mono leading-relaxed">{entry.msg}</span>
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
