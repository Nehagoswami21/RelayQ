import React from 'react';

export function DeliveryDonutChart({ counts }) {
  const succeeded = counts?.succeeded || 0;
  const retrying = (counts?.retrying || 0) + (counts?.pending || 0);
  const dlq = counts?.dlq || 0;
  const total = Math.max(1, succeeded + retrying + dlq);
  const pct = Math.round((succeeded / total) * 100);

  const r = 46;
  const circ = 2 * Math.PI * r;
  const succDash = (succeeded / total) * circ;
  const retryDash = (retrying / total) * circ;

  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 124 124" className="h-28 w-28 shrink-0" role="img" aria-label="Queue State Distribution Donut">
        <circle cx="62" cy="62" r={r} fill="none" stroke="rgba(244, 63, 94, 0.45)" strokeWidth="12" />
        <circle
          cx="62"
          cy="62"
          r={r}
          fill="none"
          stroke="#fbbf24"
          strokeWidth="12"
          strokeDasharray={`${retryDash} ${circ}`}
          strokeDashoffset={-succDash}
          transform="rotate(-90 62 62)"
        />
        <circle
          cx="62"
          cy="62"
          r={r}
          fill="none"
          stroke="#34d399"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={`${succDash} ${circ}`}
          transform="rotate(-90 62 62)"
        />
        <text x="62" y="59" textAnchor="middle" fill="#ffffff" fontSize="18" fontWeight="700">
          {pct}%
        </text>
        <text x="62" y="75" textAnchor="middle" fill="#94a3b8" fontSize="9.5">
          Delivered
        </text>
      </svg>

      <div className="space-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
          <span className="text-slate-300">Succeeded:</span>
          <span className="font-mono font-semibold text-white">{succeeded}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
          <span className="text-slate-300">Pending / Retry:</span>
          <span className="font-mono font-semibold text-white">{retrying}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
          <span className="text-slate-300">Dead-Letter Queue:</span>
          <span className="font-mono font-semibold text-white">{dlq}</span>
        </div>
      </div>
    </div>
  );
}

export function AttemptLatencyBarChart({ jobs = [] }) {
  const recent = jobs.slice(0, 7).reverse();
  if (!recent.length) {
    return (
      <div className="flex h-44 items-center justify-center text-xs text-slate-400">
        Dispatch jobs to inspect attempt counts &amp; retry overhead.
      </div>
    );
  }

  const width = 360;
  const height = 190;
  const padX = 32;
  const padTop = 22;
  const padBottom = 32;
  const chartW = width - padX - 14;
  const chartH = height - padTop - padBottom;
  const step = chartW / recent.length;
  const barW = Math.min(34, Math.max(16, step * 0.56));
  const maxAttempts = Math.max(3, ...recent.map((j) => j.attempts || 1));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Job Delivery Attempts Chart">
      {[1, 2, 3].map((tick) => {
        const y = padTop + chartH - (tick / maxAttempts) * chartH;
        return (
          <g key={tick}>
            <line x1={padX} y1={y} x2={width - 14} y2={y} stroke="rgba(148,163,184,0.14)" />
            <text x={padX - 6} y={y + 3} textAnchor="end" fill="#64748b" fontSize="9">
              {tick}x
            </text>
          </g>
        );
      })}
      {recent.map((job, idx) => {
        const att = Math.max(0.25, job.attempts || 0.25);
        const barH = (att / maxAttempts) * chartH;
        const cx = padX + step * idx + step / 2;
        const y = padTop + chartH - barH;
        const color =
          job.status === 'succeeded'
            ? '#34d399'
            : job.status === 'dlq'
              ? '#f43f5e'
              : '#fbbf24';
        return (
          <g key={job.id}>
            <rect x={cx - barW / 2} y={y} width={barW} height={Math.max(4, barH)} rx="5" fill={color} opacity="0.88" />
            <text x={cx} y={Math.max(12, y - 5)} textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontWeight="600">
              {job.attempts || 0}
            </text>
            <text x={cx} y={height - 10} textAnchor="middle" fill="#94a3b8" fontSize="8.5">
              {job.id.slice(4, 9)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function TokenBucketGauges({ buckets = [] }) {
  return (
    <div className="space-y-3" role="region" aria-label="Tenant Rate-Limit Token Buckets">
      {buckets.map((b) => {
        const pct = Math.min(100, Math.round((b.tokens / Math.max(1, b.capacity)) * 100));
        return (
          <div key={b.tenant_id} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-mono font-medium text-slate-200">{b.tenant_id}</span>
              <span className="font-mono text-[11px] text-sky-300">
                {b.tokens}/{b.capacity} tokens ({b.refill_per_sec}/s)
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  pct <= 20
                    ? 'bg-gradient-to-r from-rose-500 to-orange-500'
                    : 'bg-gradient-to-r from-sky-400 to-indigo-500'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
