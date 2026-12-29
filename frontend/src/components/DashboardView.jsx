import React from 'react';
import {
  Activity,
  AlertOctagon,
  ArrowRight,
  Play,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import {
  AttemptLatencyBarChart,
  DeliveryDonutChart,
  TokenBucketGauges,
} from './OverviewCharts';

export default function DashboardView({
  metrics,
  jobs,
  onSimulateBurst,
  onRunWorker,
  onOpenDlq,
  onOpenChaos,
  simulating,
}) {
  const counts = metrics?.counts || { pending: 0, retrying: 0, succeeded: 0, dlq: 0 };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/25 bg-sky-500/10 px-3 py-1 text-[11px] font-medium text-sky-300">
            <Sparkles className="h-3 w-3" />
            Live Reliability Telemetry
          </span>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white sm:text-3xl">
            Webhook Delivery &amp; Queue Control Plane
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Monitor async worker retries with exponential backoff + jitter, token-bucket rate limits, and dead-letter queue replays.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSimulateBurst}
            disabled={simulating}
            className="flex items-center gap-1.5 rounded-xl border border-indigo-400/35 bg-indigo-500/15 px-3.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/25"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${simulating ? 'animate-spin' : ''}`} />
            <span>Simulate Traffic Burst</span>
          </button>
          <button
            type="button"
            onClick={onRunWorker}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-sky-500 to-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-lg shadow-sky-500/20 transition hover:brightness-110"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Process Due Jobs</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          {
            label: 'Total Enqueued Jobs',
            value: metrics?.total_jobs || 0,
            sub: `${metrics?.idempotent_replays || 0} idempotent replays prevented`,
            icon: Activity,
            accent: 'text-sky-300',
          },
          {
            label: 'Delivery Success Rate',
            value: `${metrics?.success_rate ?? 100}%`,
            sub: `${counts.succeeded} delivered · ${counts.pending + counts.retrying} queued`,
            icon: Sparkles,
            accent: 'text-emerald-300',
          },
          {
            label: 'Dead-Letter Queue',
            value: counts.dlq,
            sub: `${metrics?.dlq_replays || 0} jobs manually replayed`,
            icon: AlertOctagon,
            accent: counts.dlq > 0 ? 'text-rose-300' : 'text-emerald-300',
          },
          {
            label: 'Rate-Limit 429s',
            value: metrics?.rate_limit_hits || 0,
            sub: 'Token bucket throttled bursts',
            icon: ShieldAlert,
            accent: 'text-amber-300',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="spatial-glass rounded-2xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-400">
                <span>{kpi.label}</span>
                <Icon className={`h-4 w-4 ${kpi.accent}`} />
              </div>
              <div className="mt-1.5 font-mono text-2xl font-bold text-white">{kpi.value}</div>
              <div className="mt-1 text-[11px] text-slate-400">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="spatial-glass flex flex-col justify-between rounded-2xl p-5 lg:col-span-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Delivery State Breakdown</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Terminal success vs retrying vs DLQ isolation.
            </p>
          </div>
          <div className="py-3">
            <DeliveryDonutChart counts={counts} />
          </div>
          <button
            type="button"
            onClick={onOpenDlq}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 transition hover:bg-white/10"
          >
            <span>Inspect DLQ &amp; Retry Logs</span>
            <ArrowRight className="h-3.5 w-3.5 text-sky-400" />
          </button>
        </section>

        <section className="spatial-glass space-y-3 rounded-2xl p-5 lg:col-span-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Recent Delivery Attempts</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Attempts required per job (green 200 · amber retry · red DLQ).
            </p>
          </div>
          <AttemptLatencyBarChart jobs={jobs} />
        </section>

        <section className="spatial-glass flex flex-col justify-between space-y-4 rounded-2xl p-5 lg:col-span-4">
          <div>
            <h2 className="text-sm font-semibold text-white">Multi-Tenant Token Buckets</h2>
            <p className="mt-0.5 text-[11px] text-slate-400">
              Live remaining burst capacity before HTTP 429 enforcement.
            </p>
          </div>
          <TokenBucketGauges buckets={metrics?.buckets || []} />
          <button
            type="button"
            onClick={onOpenChaos}
            className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs text-slate-200 transition hover:bg-white/10"
          >
            <span>Open Enqueue &amp; 429 Chaos Lab</span>
            <ArrowRight className="h-3.5 w-3.5 text-indigo-400" />
          </button>
        </section>
      </div>

      <section className="spatial-glass overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-white">Latest Webhook Dispatches</h2>
          <button
            type="button"
            onClick={onOpenDlq}
            className="text-xs font-medium text-sky-400 hover:text-sky-300"
          >
            View All ({jobs.length}) →
          </button>
        </div>
        <div className="divide-y divide-white/10">
          {jobs.slice(0, 4).map((job) => (
            <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-xs">
              <div className="space-y-0.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-semibold text-sky-300">{job.id}</span>
                  <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-slate-200">
                    {job.tenant_id}
                  </span>
                  <span className="font-medium text-white">{job.event_type}</span>
                </div>
                <div className="font-mono text-[11px] text-slate-400">{job.target_url}</div>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-slate-300">
                  {job.attempts}/{job.max_retries} tries
                </span>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                    job.status === 'succeeded'
                      ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/30'
                      : job.status === 'dlq'
                        ? 'bg-rose-500/15 text-rose-300 ring-1 ring-rose-400/30'
                        : 'bg-amber-500/15 text-amber-200 ring-1 ring-amber-400/30'
                  }`}
                >
                  {job.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
