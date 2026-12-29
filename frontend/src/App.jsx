import React, { useCallback, useEffect, useState } from 'react';
import Navbar from './components/Navbar';
import DashboardView from './components/DashboardView';
import EnqueueLabView from './components/EnqueueLabView';
import DlqExplorerView from './components/DlqExplorerView';
import SecurityVerifierView from './components/SecurityVerifierView';
import { relayqApi } from './services/relayqEngine';

export default function App() {
  const [activeTab, setActiveTab] = useState('overview');
  const [backendStatus, setBackendStatus] = useState({
    connected: false,
    mode: 'Local Simulation Engine',
  });
  const [jobs, setJobs] = useState([]);
  const [metrics, setMetrics] = useState({
    total_jobs: 0,
    counts: { pending: 0, retrying: 0, succeeded: 0, dlq: 0 },
    success_rate: 100,
    rate_limit_hits: 0,
    idempotent_replays: 0,
    dlq_replays: 0,
    buckets: [],
  });
  const [ticking, setTicking] = useState(false);
  const [simulating, setSimulating] = useState(false);

  const refresh = useCallback(async () => {
    const [jobList, stats] = await Promise.all([relayqApi.listJobs(), relayqApi.getMetrics()]);
    setJobs(jobList);
    setMetrics(stats);
  }, []);

  useEffect(() => {
    relayqApi.checkHealth().then(setBackendStatus);
    refresh();
  }, [refresh]);

  const handleWorkerTick = async () => {
    setTicking(true);
    try {
      await relayqApi.runWorkerTick();
      await refresh();
    } finally {
      setTicking(false);
    }
  };

  const handleSimulateBurst = async () => {
    setSimulating(true);
    try {
      const sampleEvents = [
        { tenant_id: 'acme-pro', event_type: 'invoice.finalized', simulate_mode: 'healthy' },
        { tenant_id: 'billing-svc', event_type: 'refund.processed', simulate_mode: 'flaky' },
        { tenant_id: 'acme-pro', event_type: 'webhook.sync_failed', simulate_mode: 'down', max_retries: 2 },
      ];
      for (const item of sampleEvents) {
        await relayqApi.enqueueJob(item);
      }
      await relayqApi.runWorkerTick();
      await refresh();
    } finally {
      setSimulating(false);
    }
  };

  const handleEnqueue = async (payload) => {
    const res = await relayqApi.enqueueJob(payload);
    await refresh();
    return res;
  };

  const handleRateBurst = async (tenantId, count) => {
    const results = [];
    for (let i = 0; i < count; i++) {
      results.push(
        await relayqApi.enqueueJob({
          tenant_id: tenantId,
          event_type: `burst.event_${i + 1}`,
          simulate_mode: 'healthy',
        })
      );
    }
    await refresh();
    return results;
  };

  const handleReplayJob = async (jobId) => {
    await relayqApi.replayJob(jobId);
    await relayqApi.runWorkerTick();
    await refresh();
  };

  const handleReplayAllDlq = async () => {
    await relayqApi.replayAllDlq();
    await relayqApi.runWorkerTick();
    await refresh();
  };

  const handleDeleteJob = async (jobId) => {
    await relayqApi.deleteJob(jobId);
    await refresh();
  };

  const handleResetDemo = async () => {
    relayqApi.resetDemoData();
    await refresh();
  };

  const dlqCount = metrics?.counts?.dlq || 0;
  const pendingCount = (metrics?.counts?.pending || 0) + (metrics?.counts?.retrying || 0);

  return (
    <div className="spatial-bg min-h-screen text-slate-100">
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        dlqCount={dlqCount}
        pendingCount={pendingCount}
        backendStatus={backendStatus}
        onWorkerTick={handleWorkerTick}
        ticking={ticking}
      />

      <main className="pb-14">
        {activeTab === 'overview' && (
          <DashboardView
            metrics={metrics}
            jobs={jobs}
            onSimulateBurst={handleSimulateBurst}
            onRunWorker={handleWorkerTick}
            onOpenDlq={() => setActiveTab('dlq')}
            onOpenChaos={() => setActiveTab('enqueue')}
            simulating={simulating}
          />
        )}

        {activeTab === 'enqueue' && (
          <EnqueueLabView
            onEnqueue={handleEnqueue}
            onFireRateBurst={handleRateBurst}
            onGoDlq={() => setActiveTab('dlq')}
          />
        )}

        {activeTab === 'dlq' && (
          <DlqExplorerView
            jobs={jobs}
            onReplayJob={handleReplayJob}
            onReplayAllDlq={handleReplayAllDlq}
            onDeleteJob={handleDeleteJob}
            onExportCsv={() => relayqApi.exportJobsCsv(jobs)}
            onResetDemo={handleResetDemo}
          />
        )}

        {activeTab === 'security' && <SecurityVerifierView />}
      </main>
    </div>
  );
}
