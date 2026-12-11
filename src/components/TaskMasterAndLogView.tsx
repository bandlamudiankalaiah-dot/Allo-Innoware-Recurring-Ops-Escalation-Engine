import { useState } from 'react';
import { Download, Plus, X } from 'lucide-react';
import {
  generateCompletionLogCsv,
  generateTaskMasterCsv,
} from '../data/googleSheetsBlueprint';
import {
  formatCycleKey,
  formatReadableDate,
  formatReadableDateTime,
  getTaskStatus,
} from '../engine/opsEngine';
import { OpsSystemState, ProofType } from '../types/ops';
import { StatusIndicator } from './StatusIndicator';

interface TaskMasterAndLogViewProps {
  state: OpsSystemState;
  initialSubTab?: 'MASTER' | 'LOG';
  onAddTask: (input: {
    name: string;
    description: string;
    ownerName: string;
    ownerEmail: string;
    frequencyDays: number;
    workingDaysOnly: boolean;
    proofType: ProofType;
    dueDate: string;
  }) => void;
}

function downloadTextFile(filename: string, content: string, mime = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function TaskMasterAndLogView({
  state,
  initialSubTab = 'MASTER',
  onAddTask,
}: TaskMasterAndLogViewProps) {
  const [subTab, setSubTab] = useState<'MASTER' | 'LOG'>(initialSubTab);
  const [addModalOpen, setAddModalOpen] = useState(false);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [ownerName, setOwnerName] = useState('Employee A (Ananya Rao)');
  const [ownerEmail, setOwnerEmail] = useState('ananya.rao@alloinnoware.com');
  const [frequencyDays, setFrequencyDays] = useState<number>(7);
  const [workingDaysOnly, setWorkingDaysOnly] = useState<boolean>(false);
  const [proofType, setProofType] = useState<ProofType>('TICKET_ID');
  const [dueDate, setDueDate] = useState<string>(state.simulatedNow.split('T')[0]);

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddTask({
      name,
      description,
      ownerName,
      ownerEmail,
      frequencyDays,
      workingDaysOnly,
      proofType,
      dueDate,
    });
    setName('');
    setDescription('');
    setAddModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-lg p-5">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Task Master & Immutable Completion Log
          </h2>
          <p className="text-sm text-slate-600">
            Underlying Google Sheet tabs driving recurring cycles and historical completion audits. Export either tab directly as CSV for Google Sheets import.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                subTab === 'MASTER' ? 'Allo_Task_Master.csv' : 'Allo_Completion_Log.csv',
                subTab === 'MASTER'
                  ? generateTaskMasterCsv(state)
                  : generateCompletionLogCsv(state)
              )
            }
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export {subTab === 'MASTER' ? 'Task_Master' : 'Completion_Log'} CSV</span>
          </button>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Recurring Task</span>
          </button>
        </div>
      </div>

      {/* Sheet Tab Switcher */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setSubTab('MASTER')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            subTab === 'MASTER'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Task_Master ({state.tasks.length} rows)
        </button>
        <button
          type="button"
          onClick={() => setSubTab('LOG')}
          className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
            subTab === 'LOG'
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Completion_Log ({state.completionLogs.length} entries)
        </button>
      </div>

      {subTab === 'MASTER' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Task_ID</th>
                  <th className="py-3 px-4 whitespace-nowrap">Task_Name</th>
                  <th className="py-3 px-4 whitespace-nowrap">Assigned_To</th>
                  <th className="py-3 px-4 whitespace-nowrap">Frequency</th>
                  <th className="py-3 px-4 whitespace-nowrap">Current_Cycle</th>
                  <th className="py-3 px-4 whitespace-nowrap">Next_Due_Date</th>
                  <th className="py-3 px-4 whitespace-nowrap">Last_Proof</th>
                  <th className="py-3 px-4 whitespace-nowrap">Live_Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {state.tasks.map((t) => {
                  const cycleKey = formatCycleKey(t.id, t.currentCycle);
                  const alert = state.cycleAlerts[cycleKey];
                  const status = getTaskStatus(t, state.simulatedNow, state.slaConfig, alert);
                  return (
                    <tr key={t.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                        {t.id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{t.name}</div>
                        <div className="text-xs text-slate-500">{t.proofRequirementLabel}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap text-slate-800">{t.ownerName}</td>
                      <td className="py-3 px-4 whitespace-nowrap text-xs text-slate-700">
                        <div>{t.frequencyLabel}</div>
                        <div className="text-slate-500 font-mono">
                          {t.frequencyDays}d · {t.workingDaysOnly ? 'Workdays' : 'Calendar'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        #{t.currentCycle}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-900 whitespace-nowrap">
                        {formatReadableDate(t.dueDate)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 max-w-[220px] truncate">
                        {t.lastProof || '—'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusIndicator status={status} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 whitespace-nowrap">Log_ID</th>
                  <th className="py-3 px-4 whitespace-nowrap">Cycle_Key</th>
                  <th className="py-3 px-4 whitespace-nowrap">Task_Name</th>
                  <th className="py-3 px-4 whitespace-nowrap">Completed_By</th>
                  <th className="py-3 px-4 whitespace-nowrap">Completed_At</th>
                  <th className="py-3 px-4 whitespace-nowrap">Proof / Ticket ID</th>
                  <th className="py-3 px-4 whitespace-nowrap">Timeliness</th>
                  <th className="py-3 px-4 whitespace-nowrap">Next_Due_Assigned</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {state.completionLogs.map((log) => (
                  <tr key={log.logId} className="hover:bg-slate-50/80">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 whitespace-nowrap">
                      {log.logId}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs font-medium text-slate-900 whitespace-nowrap">
                      {log.cycleKey}
                    </td>
                    <td className="py-3 px-4 text-slate-900 whitespace-nowrap">{log.taskName}</td>
                    <td className="py-3 px-4 text-slate-700 whitespace-nowrap">{log.completedBy}</td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                      {formatReadableDateTime(log.completedAt)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-800 max-w-[240px] truncate">
                      {log.proofValue}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-medium ${
                          log.timeliness === 'On Time' ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {log.timeliness}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-xs text-slate-800 whitespace-nowrap">
                      {log.nextDueDateAssigned}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Task Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddSubmit}
            className="bg-white border border-slate-200 rounded-lg w-full max-w-lg p-6 space-y-4 shadow-lg"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Add New Recurring Task to Task_Master
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure cycle cadence, owner, and proof requirement.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">Task Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Weekly Warehouse Cycle Count"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-emerald-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Assigned Employee
                </label>
                <input
                  type="text"
                  required
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Owner Email</label>
                <input
                  type="email"
                  required
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Recurrence Cadence
                </label>
                <select
                  value={frequencyDays}
                  onChange={(e) => {
                    const days = Number(e.target.value);
                    setFrequencyDays(days);
                    if (days === 1) setWorkingDaysOnly(true);
                  }}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value={1}>Daily (Every 1 day)</option>
                  <option value={7}>Every 7 days</option>
                  <option value={15}>Every 15 days</option>
                  <option value={30}>Every 30 days</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Proof Type</label>
                <select
                  value={proofType}
                  onChange={(e) => setProofType(e.target.value as ProofType)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="TICKET_ID">Portal Ticket ID</option>
                  <option value="WHATSAPP_CHECKIN">WhatsApp / Daily Check-in</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  First Due Date
                </label>
                <input
                  type="date"
                  required
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono border border-slate-300 rounded-md"
                />
              </div>

              <div className="flex items-end pb-2">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={workingDaysOnly}
                    onChange={(e) => setWorkingDaysOnly(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-700"
                  />
                  <span>Skip weekends (Mon–Fri only)</span>
                </label>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Operational Instructions
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe expected completion action and portal/channel..."
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md cursor-pointer"
              >
                Add to Task_Master
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
