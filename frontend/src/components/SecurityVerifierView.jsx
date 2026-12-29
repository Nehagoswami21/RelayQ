import React, { useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck, ShieldX, Sparkles } from 'lucide-react';
import { DEFAULT_SECRET, relayqApi } from '../services/relayqEngine';

export default function SecurityVerifierView() {
  const [secret, setSecret] = useState(DEFAULT_SECRET);
  const [rawBody, setRawBody] = useState('{"event":"invoice.paid","amount_cents":14900}');
  const [signatureHeader, setSignatureHeader] = useState('');
  const [verifyResult, setVerifyResult] = useState(null);

  const handleSign = async () => {
    const sig = await relayqApi.signWebhookPayload(rawBody, secret);
    setSignatureHeader(sig);
    setVerifyResult(null);
  };

  const handleVerify = async () => {
    const res = await relayqApi.verifyWebhookSignature(rawBody, signatureHeader, secret);
    setVerifyResult(res);
  };

  const handleTamper = async () => {
    const tampered = rawBody.includes('14900')
      ? rawBody.replace('14900', '100')
      : `${rawBody} `;
    setRawBody(tampered);
    if (signatureHeader) {
      const res = await relayqApi.verifyWebhookSignature(tampered, signatureHeader, secret);
      setVerifyResult(res);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div>
        <h1 className="text-2xl font-semibold text-white">HMAC-SHA256 Webhook Verifier &amp; API</h1>
        <p className="mt-1 text-xs text-slate-400">
          Cryptographically sign payloads with timestamp replay protection (`t=&lt;unix&gt;,v1=&lt;hmac_sha256&gt;`) and test payload tampering detection live.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="spatial-glass space-y-4 rounded-2xl p-6 lg:col-span-7">
          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
              <KeyRound className="h-3.5 w-3.5 text-sky-400" />
              Shared Signing Secret
            </span>
            <input
              type="text"
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2 font-mono text-xs text-white outline-none focus:border-sky-400/60"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">Raw Webhook JSON Body</span>
            <textarea
              rows={3}
              value={rawBody}
              onChange={(e) => setRawBody(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#070b13] p-3 font-mono text-xs text-sky-100 outline-none focus:border-sky-400/60"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">X-RelayQ-Signature Header</span>
            <input
              type="text"
              value={signatureHeader}
              onChange={(e) => setSignatureHeader(e.target.value)}
              placeholder="Click 'Sign Payload' to generate HMAC-SHA256 header..."
              className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2 font-mono text-xs text-emerald-200 outline-none focus:border-sky-400/60"
            />
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleSign}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:brightness-110"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Sign Payload</span>
            </button>
            <button
              type="button"
              disabled={!signatureHeader}
              onClick={handleVerify}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-45"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Verify Signature</span>
            </button>
            <button
              type="button"
              disabled={!signatureHeader}
              onClick={handleTamper}
              className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-3.5 py-2 text-xs font-medium text-amber-200 hover:bg-amber-500/25 disabled:opacity-45"
            >
              Tamper Body &amp; Re-Verify
            </button>
          </div>

          {verifyResult && (
            <div
              className={`flex items-start gap-2.5 rounded-xl border p-3.5 text-xs ${
                verifyResult.valid
                  ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-100'
                  : 'border-rose-400/35 bg-rose-500/15 text-rose-100'
              }`}
            >
              {verifyResult.valid ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <ShieldX className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
              )}
              <div>
                <div className="font-semibold text-white">
                  {verifyResult.valid ? 'Authentic Signature' : 'Verification Rejected'}
                </div>
                <p className="mt-0.5 text-slate-200">{verifyResult.reason}</p>
              </div>
            </div>
          )}
        </section>

        <aside className="spatial-glass space-y-4 rounded-2xl p-6 lg:col-span-5">
          <h2 className="text-sm font-semibold text-white">FastAPI Engine API Endpoints</h2>
          <div className="space-y-2.5 font-mono text-[11px]">
            {[
              { method: 'POST', path: '/api/jobs', desc: 'Enqueue job (Idempotency-Key + Token Bucket 429)' },
              { method: 'POST', path: '/api/worker/tick', desc: 'Process pending/retrying jobs with jitter backoff' },
              { method: 'GET', path: '/api/jobs?status=dlq', desc: 'Query jobs and inspect attempt trace logs' },
              { method: 'POST', path: '/api/jobs/{id}/replay', desc: 'Reset DLQ job attempts and re-enqueue' },
              { method: 'POST', path: '/api/dlq/replay-all', desc: 'Bulk replay all exhausted dead-letter jobs' },
              { method: 'POST', path: '/api/webhooks/verify', desc: 'Constant-time HMAC-SHA256 & 300s replay check' },
            ].map((ep) => (
              <div key={ep.path} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                <div className="flex items-center gap-2">
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-semibold text-sky-300">
                    {ep.method}
                  </span>
                  <span className="text-white">{ep.path}</span>
                </div>
                <p className="mt-1 font-sans text-slate-400">{ep.desc}</p>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
