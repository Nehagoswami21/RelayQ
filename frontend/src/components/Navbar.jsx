import React from 'react';
import {
  Activity,
  AlertOctagon,
  Play,
  Send,
  ShieldCheck,
  Zap,
} from 'lucide-react';

export default function Navbar({
  activeTab,
  onSelectTab,
  dlqCount,
  pendingCount,
  backendStatus,
  onWorkerTick,
  ticking,
}) {
  const tabs = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'enqueue', label: 'Enqueue & Chaos Lab', icon: Send },
    { id: 'dlq', label: 'DLQ & Jobs', icon: AlertOctagon, badge: dlqCount },
    { id: 'security', label: 'HMAC Verifier & API', icon: ShieldCheck },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#090d16]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => onSelectTab('overview')}
          className="flex items-center gap-3 text-left transition hover:opacity-90"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 shadow-lg shadow-sky-500/25">
            <Zap className="h-4 w-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-white">RelayQ</span>
              <span className="rounded-md border border-sky-400/25 bg-sky-500/10 px-1.5 py-0.5 text-[10px] font-medium text-sky-300">
                Ops Engine
              </span>
            </div>
            <p className="text-[11px] text-slate-400">Task Queue, Rate Limiter &amp; Webhook DLQ</p>
          </div>
        </button>

        <nav
          aria-label="Primary ops views"
          className="flex flex-wrap items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] p-1"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectTab(tab.id)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  active
                    ? 'bg-gradient-to-r from-sky-500/25 to-indigo-500/25 text-white ring-1 ring-sky-400/40 shadow-sm'
                    : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{tab.label}</span>
                {typeof tab.badge === 'number' && tab.badge > 0 && (
                  <span className="rounded-full bg-rose-500/25 px-1.5 py-0.2 text-[10px] font-semibold text-rose-200">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] sm:flex">
            <span
              className={`h-2 w-2 rounded-full ${
                backendStatus.connected
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                  : 'bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]'
              }`}
            />
            <span className="text-slate-300">{backendStatus.mode}</span>
          </div>

          <button
            type="button"
            onClick={onWorkerTick}
            disabled={ticking}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-3 py-1.5 text-xs font-semibold text-white shadow-md shadow-emerald-500/20 transition hover:brightness-110 disabled:opacity-60"
          >
            <Play className="h-3 w-3" />
            <span>{ticking ? 'Draining...' : `Run Worker (${pendingCount})`}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
