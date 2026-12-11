import { useMemo, useState } from 'react';
import { BellRing, CheckSquare, Clock, Play, Settings2 } from 'lucide-react';
import {
  formatCycleKey,
  formatReadableDate,
  formatReadableDateTime,
  getCycleThresholds,
  getTaskStatus,
} from '../engine/opsEngine';
import { OpsSystemState, SLAConfig } from '../types/ops';
import { StatusIndicator } from './StatusIndicator';

interface ManagerMonitorViewProps {
  state: OpsSystemState;
  onAcknowledge: (taskId: string, cycleNumber: number, managerName: string, note: string) => void;
  onRunSweep: () => void;
  onUpdateSlaConfig: (config: SLAConfig) => void;
}

export function ManagerMonitorView({
  state,
  onAcknowledge,
  onRunSweep,
  onUpdateSlaConfig,
}: ManagerMonitorViewProps) {
  const [ackTarget, setAckTarget] = useState<{ taskId: string; cycle: number; name: string } | null>(
    null
  );
  const [ackNote, setAckNote] = useState('');
  const [showSlaEditor, setShowSlaEditor] = useState(false);
  const [draftSla, setDraftSla] = useState<SLAConfig>(state.slaConfig);

  const enrichedRows = useMemo(() => {
    return state.tasks.map((task) => {
      const cycleKey = formatCycleKey(task.id, task.currentCycle);
      const alert = state.cycleAlerts[cycleKey];
      const status = getTaskStatus(task, state.simulatedNow, state.slaConfig, alert);
      const thresholds = getCycleThresholds(task.dueDate, state.slaConfig);
      return { task, cycleKey, alert, status, thresholds };
    });
  }, [state]);

  const metrics = useMemo(() => {
    let dueToday = 0;
    let overdue = 0;
    let awaitingAck = 0;
    let escalated = 0;
    for (const r of enrichedRows) {
      if (r.status === 'DUE_TODAY') dueToday += 1;
      if (r.status === 'OVERDUE' || r.status === 'OVERDUE_ALERTED' || r.status === 'OVERDUE_ACKED')
        overdue += 1;
      if (r.alert?.managerAlertSentAt && !r.alert?.managerAcknowledgedAt) awaitingAck += 1;
      if (r.status === 'ESCALATED') escalated += 1;
    }
    return { dueToday, overdue, awaitingAck, escalated };
  }, [enrichedRows]);

  const handleSaveAck = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ackTarget) return;
    onAcknowledge(ackTarget.taskId, ackTarget.cycle, 'Ops Manager', ackNote);
    setAckTarget(null);
    setAckNote('');
  };

  const handleSaveSla = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSlaConfig(draftSla);
    setShowSlaEditor(false);
  };

  return (
    <div className="space-y-6">
      {/* Top Consolidated Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-lg p-5">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Manager Monitor & Escalation Console
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Unified cross-team visibility across all recurring owners without inspecting individual sheets. Acknowledge Tier-1 same-day alerts and verify SLA timelines before Tier-2 leadership escalation triggers.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraftSla(state.slaConfig);
              setShowSlaEditor((v) => !v);
            }}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>SLA Timing Config</span>
          </button>

          <button
            type="button"
            onClick={onRunSweep}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run Automation Sweep</span>
          </button>
        </div>
      </div>

      {/* 4-column Clean Hairline KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-lg divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Due Today</div>
          <div className="text-2xl font-semibold text-slate-900 font-mono tabular-nums mt-1">
            {metrics.dueToday}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Cutoff at {state.slaConfig.cutoffTime}</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Overdue Active Cycles</div>
          <div className="text-2xl font-semibold text-amber-700 font-mono tabular-nums mt-1">
            {metrics.overdue}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Past daily EOD deadline</div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Pending Manager Ack</div>
          <div className="text-2xl font-semibold text-red-700 font-mono tabular-nums mt-1">
            {metrics.awaitingAck}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Ack by {state.slaConfig.managerAckDeadlineTime} next work day
          </div>
        </div>
        <div className="p-4">
          <div className="text-xs font-medium text-slate-500">Escalated to Leadership</div>
          <div className="text-2xl font-semibold text-red-800 font-mono tabular-nums mt-1">
            {metrics.escalated}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Triggers at {state.slaConfig.leadershipEscalationTime} next work day
          </div>
        </div>
      </div>

      {/* Optional Inline SLA Timing Config Editor */}
      {showSlaEditor && (
        <form
          onSubmit={handleSaveSla}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">
              SLA_Config Tab Parameters
            </h3>
            <span className="text-xs text-slate-500">
              Adjust cutoff & escalation windows (24h HH:MM format)
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Daily Cutoff</label>
              <input
                type="time"
                value={draftSla.cutoffTime}
                onChange={(e) => setDraftSla({ ...draftSla, cutoffTime: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Same-Day Mgr Alert</label>
              <input
                type="time"
                value={draftSla.managerAlertTime}
                onChange={(e) => setDraftSla({ ...draftSla, managerAlertTime: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Mgr Ack Deadline (+1d)</label>
              <input
                type="time"
                value={draftSla.managerAckDeadlineTime}
                onChange={(e) =>
                  setDraftSla({ ...draftSla, managerAckDeadlineTime: e.target.value })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Leadership Esc (+1d)</label>
              <input
                type="time"
                value={draftSla.leadershipEscalationTime}
                onChange={(e) =>
                  setDraftSla({ ...draftSla, leadershipEscalationTime: e.target.value })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Manager Email</label>
              <input
                type="email"
                value={draftSla.managerEmail}
                onChange={(e) => setDraftSla({ ...draftSla, managerEmail: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Leadership Email</label>
              <input
                type="email"
                value={draftSla.leadershipEmail}
                onChange={(e) => setDraftSla({ ...draftSla, leadershipEmail: e.target.value })}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSlaEditor(false)}
              className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
            >
              Apply SLA Config
            </button>
          </div>
        </form>
      )}

      {/* Last Sweep Result Banner */}
      {state.lastSweepSummary && (
        <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-100 border border-slate-200 rounded-lg px-4 py-2.5 text-xs text-slate-700">
          <div className="flex items-center gap-2 font-mono tabular-nums">
            <BellRing className="w-3.5 h-3.5 text-slate-600" />
            <span>
              Sweep #{state.sweepRunCount} ran at {formatReadableDateTime(state.lastSweepSummary.ranAt)}
            </span>
            <span aria-hidden="true">·</span>
            <span>{state.lastSweepSummary.managerAlertsSent} Manager Alerts dispatched</span>
            <span aria-hidden="true">·</span>
            <span>
              {state.lastSweepSummary.leadershipEscalationsSent} Leadership Escalations dispatched
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-emerald-800">
              {state.lastSweepSummary.duplicatesPrevented} duplicate triggers blocked
            </span>
          </div>
        </div>
      )}

      {/* Consolidated Cross-Team Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Task & Cycle Key</th>
                <th className="py-3 px-4 whitespace-nowrap">Owner</th>
                <th className="py-3 px-4 whitespace-nowrap">Current Status</th>
                <th className="py-3 px-4 whitespace-nowrap">SLA Windows</th>
                <th className="py-3 px-4 whitespace-nowrap">Manager Review / Ack</th>
                <th className="py-3 px-4 whitespace-nowrap text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {enrichedRows.map(({ task, cycleKey, alert, status, thresholds }) => {
                const canAck =
                  (status === 'OVERDUE' ||
                    status === 'OVERDUE_ALERTED' ||
                    status === 'ESCALATED' ||
                    Boolean(alert?.managerAlertSentAt)) &&
                  !alert?.managerAcknowledgedAt;

                return (
                  <tr key={task.id} className="hover:bg-slate-50/80 transition-colors align-top">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900">{task.name}</div>
                      <div className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                        {cycleKey} · {task.frequencyLabel}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="text-slate-900 font-medium">{task.ownerName}</div>
                      <div className="text-xs text-slate-500">{task.ownerEmail}</div>
                    </td>

                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusIndicator status={status} />
                      <div className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                        Due {formatReadableDate(task.dueDate)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-xs text-slate-600 font-mono tabular-nums space-y-1">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span>Mgr Alert: {thresholds.managerAlertIso.replace('T', ' ').slice(0, 16)}</span>
                      </div>
                      <div className="text-slate-500 pl-4.5">
                        Ldr Esc: {thresholds.leadershipEscalationIso.replace('T', ' ').slice(0, 16)}
                      </div>
                    </td>

                    <td className="py-3.5 px-4 text-xs">
                      {alert?.managerAcknowledgedAt ? (
                        <div className="space-y-0.5">
                          <div className="font-medium text-emerald-800">
                            Acknowledged · {formatReadableDateTime(alert.managerAcknowledgedAt)}
                          </div>
                          <div className="text-slate-600 max-w-xs">{alert.managerActionNote}</div>
                        </div>
                      ) : alert?.managerAlertSentAt ? (
                        <div className="text-amber-800 font-medium">
                          Alert sent {formatReadableDateTime(alert.managerAlertSentAt)} — Awaiting Ack
                        </div>
                      ) : (
                        <span className="text-slate-400">No active alert</span>
                      )}

                      {alert?.leadershipEscalatedAt && (
                        <div className="text-red-700 font-medium mt-1 max-w-xs">
                          Escalated {formatReadableDateTime(alert.leadershipEscalatedAt)}: {alert.escalationReason}
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {canAck ? (
                        <button
                          type="button"
                          onClick={() =>
                            setAckTarget({
                              taskId: task.id,
                              cycle: task.currentCycle,
                              name: task.name,
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                        >
                          <CheckSquare className="w-3.5 h-3.5" />
                          <span>Acknowledge</span>
                        </button>
                      ) : alert?.managerAcknowledgedAt ? (
                        <span className="text-xs text-slate-500">Reviewed</span>
                      ) : (
                        <span className="text-xs text-slate-400">Nominal</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Manager Acknowledgement Modal */}
      {ackTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveAck}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-6 space-y-4 shadow-lg"
          >
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Acknowledge Pending Task Alert
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Recording review for {ackTarget.name} ({ackTarget.taskId} · Cycle #{ackTarget.cycle}). Note that if the task remains incomplete past {state.slaConfig.leadershipEscalationTime} next working day, Leadership Escalation still fires automatically.
              </p>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Manager Follow-up Action Note
              </label>
              <textarea
                rows={3}
                required
                value={ackNote}
                onChange={(e) => setAckNote(e.target.value)}
                placeholder="e.g. Pinged employee on WhatsApp; portal ticket creation in progress before 10:00 AM."
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setAckTarget(null)}
                className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
              >
                Confirm Acknowledgement
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
