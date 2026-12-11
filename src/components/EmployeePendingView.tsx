import { useMemo, useState } from 'react';
import { Check, MessageSquare, Search, Smartphone, Ticket, X } from 'lucide-react';
import {
  formatCycleKey,
  formatReadableDate,
  formatReadableDateTime,
  getTaskStatus,
} from '../engine/opsEngine';
import { OpsSystemState, RecurringTask } from '../types/ops';
import { StatusIndicator } from './StatusIndicator';

interface EmployeePendingViewProps {
  state: OpsSystemState;
  onCompleteTask: (
    taskId: string,
    proofValue: string,
    channel: 'Sheet Inline' | 'Daily WhatsApp Check-in',
    actorOverride?: string
  ) => void;
}

const WHATSAPP_PRESETS = [
  'WA-GRP: Daily ops summary & dispatch status shared (0 blockers)',
  'WA-GRP: EOD shift handover posted in #Allo-Ops WhatsApp group',
  'WA-GRP: Inventory & floor readiness update posted on WhatsApp',
];

export function EmployeePendingView({ state, onCompleteTask }: EmployeePendingViewProps) {
  const [selectedOwner, setSelectedOwner] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [showScheduled, setShowScheduled] = useState<boolean>(true);
  const [proofInputs, setProofInputs] = useState<Record<string, string>>({});
  const [rowError, setRowError] = useState<Record<string, string>>({});
  const [lastCompletedFeedback, setLastCompletedFeedback] = useState<string | null>(null);

  // Mobile Daily WhatsApp Form Simulator modal
  const [waModalOpen, setWaModalOpen] = useState(false);
  const [waModalTaskId, setWaModalTaskId] = useState<string>('TSK-001');
  const [waModalNote, setWaModalNote] = useState<string>(WHATSAPP_PRESETS[0]);

  const owners = useMemo(() => {
    const unique = Array.from(new Set(state.tasks.map((t) => t.ownerName)));
    return unique;
  }, [state.tasks]);

  const filteredTasks = useMemo(() => {
    return state.tasks.filter((task) => {
      if (selectedOwner !== 'ALL' && task.ownerName !== selectedOwner) return false;
      const cycleKey = formatCycleKey(task.id, task.currentCycle);
      const status = getTaskStatus(task, state.simulatedNow, state.slaConfig, state.cycleAlerts[cycleKey]);
      if (!showScheduled && status === 'SCHEDULED') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          task.id.toLowerCase().includes(q) ||
          task.name.toLowerCase().includes(q) ||
          task.ownerName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state, selectedOwner, searchQuery, showScheduled]);

  const dailyTasks = useMemo(
    () => state.tasks.filter((t) => t.proofType === 'WHATSAPP_CHECKIN'),
    [state.tasks]
  );

  const handleInlineComplete = (task: RecurringTask) => {
    const rawProof =
      proofInputs[task.id] ||
      (task.proofType === 'WHATSAPP_CHECKIN' ? WHATSAPP_PRESETS[0] : '');
    const proof = rawProof.trim();

    if (!proof) {
      setRowError((prev) => ({
        ...prev,
        [task.id]: 'Enter Ticket ID (e.g. PORTAL-4821) before completing.',
      }));
      return;
    }

    if (task.proofType === 'TICKET_ID' && proof.length < 4) {
      setRowError((prev) => ({
        ...prev,
        [task.id]: 'Ticket ID must be at least 4 characters.',
      }));
      return;
    }

    setRowError((prev) => ({ ...prev, [task.id]: '' }));
    const channel = task.proofType === 'WHATSAPP_CHECKIN' ? 'Daily WhatsApp Check-in' : 'Sheet Inline';
    onCompleteTask(task.id, proof, channel);
    setProofInputs((prev) => ({ ...prev, [task.id]: '' }));
    setLastCompletedFeedback(
      `${task.name} (${task.id} · Cycle #${task.currentCycle}) closed with proof "${proof}". Next cycle scheduled automatically.`
    );
  };

  const handleWaFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const task = state.tasks.find((t) => t.id === waModalTaskId);
    if (!task) return;
    const proof = waModalNote.trim() || WHATSAPP_PRESETS[0];
    onCompleteTask(task.id, proof, 'Daily WhatsApp Check-in', task.ownerName);
    setWaModalOpen(false);
    setLastCompletedFeedback(
      `Daily Form check-in recorded for ${task.ownerName}: Cycle #${task.currentCycle} closed and next working-day cycle created.`
    );
  };

  const actionableCount = state.tasks.filter((t) => {
    const s = getTaskStatus(
      t,
      state.simulatedNow,
      state.slaConfig,
      state.cycleAlerts[formatCycleKey(t.id, t.currentCycle)]
    );
    return s !== 'SCHEDULED';
  }).length;

  return (
    <div className="space-y-6">
      {/* Header summary & single-point operating explanation */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-lg p-5">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Employee Pending View — Single-Point Operating Sheet
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Employees filter by their name, view active due or overdue cycles, enter their Ticket ID or WhatsApp check-in directly in the row, and click Complete. Task_Master and Completion_Log update in one step.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {dailyTasks.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setWaModalTaskId(dailyTasks[0].id);
                setWaModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Smartphone className="w-4 h-4 text-emerald-700" />
              <span>10-Sec WhatsApp Check-in Form</span>
            </button>
          )}
        </div>
      </div>

      {lastCompletedFeedback && (
        <div className="flex items-center justify-between gap-4 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3 text-sm text-emerald-900">
          <div className="flex items-center gap-2.5">
            <Check className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{lastCompletedFeedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setLastCompletedFeedback(null)}
            className="text-emerald-700 hover:text-emerald-900 p-1 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white border border-slate-200 rounded-lg p-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSelectedOwner('ALL')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedOwner === 'ALL'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Team ({actionableCount} due)
          </button>
          {owners.map((owner) => (
            <button
              key={owner}
              type="button"
              onClick={() => setSelectedOwner(owner)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedOwner === owner
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {owner.split(' (')[0]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer select-none whitespace-nowrap">
            <input
              type="checkbox"
              checked={showScheduled}
              onChange={(e) => setShowScheduled(e.target.checked)}
              className="rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
            />
            <span>Include upcoming scheduled cycles</span>
          </label>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search task or ID..."
              className="pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-emerald-600 focus:bg-white w-48"
            />
          </div>
        </div>
      </div>

      {/* Spreadsheet-style Operating Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 whitespace-nowrap">Task & Cycle</th>
                <th className="py-3 px-4 whitespace-nowrap">Assigned To</th>
                <th className="py-3 px-4 whitespace-nowrap">Frequency</th>
                <th className="py-3 px-4 whitespace-nowrap">Due Date</th>
                <th className="py-3 px-4 whitespace-nowrap">Status</th>
                <th className="py-3 px-4 whitespace-nowrap min-w-[320px]">
                  Single-Point Proof Input & Action
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredTasks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-slate-500">
                    No tasks match the current filter. Toggle "Include upcoming scheduled cycles" or reset filters.
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const cycleKey = formatCycleKey(task.id, task.currentCycle);
                  const alert = state.cycleAlerts[cycleKey];
                  const status = getTaskStatus(task, state.simulatedNow, state.slaConfig, alert);
                  const currentInput = proofInputs[task.id] ?? '';
                  const err = rowError[task.id];

                  return (
                    <tr
                      key={task.id}
                      className="hover:bg-slate-50/80 transition-colors align-top"
                    >
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-slate-900">{task.name}</div>
                        <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                          <span>{task.id}</span>
                          <span aria-hidden="true">·</span>
                          <span>Cycle #{task.currentCycle}</span>
                        </div>
                        <p className="text-xs text-slate-500 mt-1 max-w-xs">{task.description}</p>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-medium text-slate-800">{task.ownerName}</div>
                        <div className="text-xs text-slate-500">{task.ownerRole}</div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="text-slate-800">{task.frequencyLabel}</div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          Cutoff {state.slaConfig.cutoffTime}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap font-mono tabular-nums">
                        <div className="text-slate-900 font-medium">
                          {formatReadableDate(task.dueDate)}
                        </div>
                        {task.lastCompletedAt && (
                          <div className="text-xs text-slate-500 mt-0.5">
                            Last: {formatReadableDateTime(task.lastCompletedAt)}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusIndicator status={status} />
                        {alert?.managerAcknowledgedAt && (
                          <div className="text-xs text-slate-500 mt-1">
                            Acked by {alert.managerAcknowledgedBy}
                          </div>
                        )}
                      </td>

                      <td className="py-3.5 px-4">
                        <div className="space-y-2">
                          <div className="flex items-center gap-2">
                            {task.proofType === 'TICKET_ID' ? (
                              <div className="relative flex-1">
                                <Ticket className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  value={currentInput}
                                  onChange={(e) => {
                                    setProofInputs((prev) => ({
                                      ...prev,
                                      [task.id]: e.target.value,
                                    }));
                                    if (err) setRowError((prev) => ({ ...prev, [task.id]: '' }));
                                  }}
                                  placeholder="Enter Ticket ID (e.g. PORTAL-4821)"
                                  className="w-full pl-8 pr-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                                />
                              </div>
                            ) : (
                              <div className="relative flex-1">
                                <MessageSquare className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                                <input
                                  type="text"
                                  value={currentInput || WHATSAPP_PRESETS[0]}
                                  onChange={(e) =>
                                    setProofInputs((prev) => ({
                                      ...prev,
                                      [task.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="WhatsApp update confirmation..."
                                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                                />
                              </div>
                            )}

                            <button
                              type="button"
                              onClick={() => handleInlineComplete(task)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                              <span>
                                {task.proofType === 'WHATSAPP_CHECKIN'
                                  ? 'Confirm Check-in'
                                  : 'Complete Cycle'}
                              </span>
                            </button>
                          </div>

                          {err && <p className="text-xs text-red-600">{err}</p>}
                          <div className="text-xs text-slate-500">
                            Required: {task.proofRequirementLabel}
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Daily WhatsApp Check-in Form Simulator Modal */}
      {waModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md p-6 space-y-4 shadow-lg">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Daily WhatsApp Check-in (Google Form Link)
                </h3>
                <p className="text-xs text-slate-500 mt-1">
                  Employees tap their bookmarked 10-second form right after posting in the Ops WhatsApp group. Apps Script routes submission directly into Task_Master & Completion_Log.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleWaFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Daily Task / Employee
                </label>
                <select
                  value={waModalTaskId}
                  onChange={(e) => setWaModalTaskId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                >
                  {dailyTasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.ownerName} — {t.name} (Cycle #{t.currentCycle})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Quick Confirmation / WhatsApp Summary
                </label>
                <div className="space-y-1.5 mb-2">
                  {WHATSAPP_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setWaModalNote(preset)}
                      className={`w-full text-left px-3 py-1.5 text-xs rounded-md border transition-colors cursor-pointer ${
                        waModalNote === preset
                          ? 'border-emerald-700 bg-emerald-50 text-emerald-900 font-medium'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  value={waModalNote}
                  onChange={(e) => setWaModalNote(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setWaModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
                >
                  Submit Daily Check-in
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
