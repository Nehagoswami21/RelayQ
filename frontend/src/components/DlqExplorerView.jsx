import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';

export default function DlqExplorerView({
  jobs,
  onReplayJob,
  onReplayAllDlq,
  onDeleteJob,
  onExportCsv,
  onResetDemo,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const filtered = jobs.filter((j) => {
    if (statusFilter !== 'all' && j.status !== statusFilter) return false;
    if (
      query.trim() &&
      !`${j.id} ${j.tenant_id} ${j.event_type} ${j.target_url}`
        .toLowerCase()
        .includes(query.trim().toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const dlqCount = jobs.filter((j) => j.status === 'dlq').length;

  return (
    <div className="mx-auto max-w-6xl space-y-5 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-white">Dead-Letter Queue &amp; Jobs Explorer</h1>
          <p className="mt-1 text-xs text-slate-400">
            Inspect full delivery attempt logs, backoff timings, HMAC signatures, and replay failed DLQ tasks.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dlqCount > 0 && (
            <button
              type="button"
              onClick={onReplayAllDlq}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:brightness-110"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Replay All DLQ ({dlqCount})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExportCsv}
            className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.05] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-white/10"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={onResetDemo}
            className="rounded-xl border border-white/10 bg-white/[0.05] px-3 py-2 text-xs text-slate-300 hover:bg-white/10"
          >
            Reset Demo
          </button>
        </div>
      </div>

      <div className="spatial-glass flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap gap-1.5">
          {['all', 'pending', 'retrying', 'succeeded', 'dlq'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium uppercase transition ${
                statusFilter === st
                  ? 'bg-sky-500/25 text-sky-200 ring-1 ring-sky-400/50'
                  : 'bg-white/[0.04] text-slate-400 hover:text-white'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter ID, tenant, event..."
            className="w-full rounded-xl border border-white/10 bg-slate-950/70 py-2 pl-8 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-sky-400/60"
          />
        </div>
      </div>

      <section className="spatial-glass overflow-hidden rounded-2xl">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            No matching jobs for this filter.
          </div>
        ) : (
          <div className="divide-y divide-white/10">
            {filtered.map((job) => {
              const expanded = expandedId === job.id;
              return (
                <div key={job.id}>
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs hover:bg-white/[0.02]">
                    <button
                      type="button"
                      onClick={() => setExpandedId(expanded ? null : job.id)}
                      className="flex flex-1 items-center gap-3 text-left"
                    >
                      {expanded ? (
                        <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-sky-300">{job.id}</span>
                          <span className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-slate-200">
                            {job.tenant_id}
                          </span>
                          <span className="font-medium text-white">{job.event_type}</span>
                          {job.idempotency_key && (
                            <span className="rounded border border-indigo-400/30 bg-indigo-500/10 px-1.5 py-0.5 font-mono text-[10px] text-indigo-200">
                              key: {job.idempotency_key}
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                          {job.target_url}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5">
                      <span className="font-mono text-slate-300">
                        {job.attempts}/{job.max_retries} · HTTP {job.last_status_code || '-'}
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
                      {(job.status === 'dlq' || job.status === 'retrying') && (
                        <button
                          type="button"
                          onClick={() => onReplayJob(job.id)}
                          className="flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                        >
                          <RotateCcw className="h-3 w-3" />
                          <span>Replay</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteJob(job.id)}
                        title="Delete job"
                        className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-slate-400 hover:border-rose-400/30 hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {expanded && (
                    <div className="space-y-3 border-t border-white/10 bg-slate-950/50 px-6 py-4 text-xs">
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div>
                          <div className="mb-1 font-semibold text-slate-400">Payload</div>
                          <pre className="overflow-x-auto rounded-lg border border-white/10 bg-[#070b13] p-2.5 font-mono text-[11px] text-sky-200">
                            {JSON.stringify(job.payload, null, 2)}
                          </pre>
                        </div>
                        <div>
                          <div className="mb-1 font-semibold text-slate-400">
                            Attempt Timeline &amp; Backoff Trace
                          </div>
                          {job.attempt_log?.length ? (
                            <div className="space-y-1.5">
                              {job.attempt_log.map((log, i) => (
                                <div
                                  key={i}
                                  className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 font-mono text-[11px]"
                                >
                                  <span className="text-slate-400">[{log.timestamp}]</span>{' '}
                                  <span className="font-semibold text-white">Attempt #{log.attempt}:</span>{' '}
                                  <span
                                    className={
                                      log.status_code < 300 ? 'text-emerald-300' : 'text-rose-300'
                                    }
                                  >
                                    HTTP {log.status_code}
                                  </span>{' '}
                                  {log.error && <span className="text-slate-300">— {log.error}</span>}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-slate-400">Queued — click Run Worker to process.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
