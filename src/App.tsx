import { useEffect, useMemo, useState } from 'react';
import {
  CheckSquare,
  Clock,
  FileCode2,
  FlaskConical,
  LayoutList,
  Mail,
  Menu,
  RotateCcw,
  ShieldCheck,
  Table2,
  X,
} from 'lucide-react';
import { AlertOutboxView } from './components/AlertOutboxView';
import { EmployeePendingView } from './components/EmployeePendingView';
import { GoogleSheetsPackageView } from './components/GoogleSheetsPackageView';
import { ManagerMonitorView } from './components/ManagerMonitorView';
import { TaskMasterAndLogView } from './components/TaskMasterAndLogView';
import { TestRunnerView } from './components/TestRunnerView';
import {
  acknowledgeManagerAlert,
  addRecurringTask,
  advanceSimulatedTime,
  completeTaskCycle,
  createInitialState,
  formatCycleKey,
  formatReadableDateTime,
  getTaskStatus,
  nextWorkingDayStr,
  runAutomationSweep,
} from './engine/opsEngine';
import { OpsSystemState, ProofType, SLAConfig } from './types/ops';

type ActiveTab =
  | 'PENDING'
  | 'MANAGER'
  | 'MASTER'
  | 'OUTBOX'
  | 'TESTS'
  | 'BLUEPRINT';

const STORAGE_KEY = 'allo_innoware_ops_state_v1';

const TAB_LABELS: Record<ActiveTab, string> = {
  PENDING: 'Employee Pending View',
  MANAGER: 'Manager Monitor & Ack',
  MASTER: 'Task Master & Completion Log',
  OUTBOX: 'Email Alert Outbox',
  TESTS: 'Test Suite (Tests 1–8)',
  BLUEPRINT: 'Google Sheets & Code.gs',
};

function loadSavedState(): OpsSystemState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as OpsSystemState;
      if (parsed && Array.isArray(parsed.tasks) && parsed.slaConfig) {
        return parsed;
      }
    }
  } catch {
    // Fallback to initial state
  }
  return createInitialState();
}

export default function App() {
  const [state, setState] = useState<OpsSystemState>(() => loadSavedState());
  const [activeTab, setActiveTab] = useState<ActiveTab>('PENDING');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [state]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((curr) => (curr === msg ? null : curr));
    }, 4500);
  };

  const counts = useMemo(() => {
    let pendingAction = 0;
    let managerAlerts = 0;
    for (const t of state.tasks) {
      const cycleKey = formatCycleKey(t.id, t.currentCycle);
      const alert = state.cycleAlerts[cycleKey];
      const status = getTaskStatus(t, state.simulatedNow, state.slaConfig, alert);
      if (status !== 'SCHEDULED') pendingAction += 1;
      if (status === 'OVERDUE' || status === 'OVERDUE_ALERTED' || status === 'ESCALATED') {
        managerAlerts += 1;
      }
    }
    return {
      pendingAction,
      managerAlerts,
      emails: state.dispatchedEmails.length,
    };
  }, [state]);

  const handleCompleteTask = (
    taskId: string,
    proofValue: string,
    channel: 'Sheet Inline' | 'Daily WhatsApp Check-in',
    actorOverride?: string
  ) => {
    try {
      const { nextState } = completeTaskCycle(state, taskId, proofValue, channel, actorOverride);
      setState(nextState);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to complete task.');
    }
  };

  const handleAcknowledge = (
    taskId: string,
    cycleNumber: number,
    managerName: string,
    note: string
  ) => {
    setState((prev) => acknowledgeManagerAlert(prev, taskId, cycleNumber, managerName, note));
    showToast(`Manager acknowledgement recorded for ${taskId} (Cycle #${cycleNumber}).`);
  };

  const handleRunSweep = () => {
    const res = runAutomationSweep(state);
    setState(res.nextState);
    showToast(
      `Sweep complete: ${res.managerAlertsSent} Manager Alerts, ${res.leadershipEscalationsSent} Leadership Escalations, ${res.duplicatesPrevented} duplicates blocked.`
    );
  };

  const handleJumpSameDayAlert = () => {
    const todayStr = state.simulatedNow.split('T')[0];
    const target = `${todayStr}T18:35:00`;
    const res = advanceSimulatedTime(state, target, true);
    setState(res.nextState);
    showToast(
      `Clock set to 18:35 (${todayStr}): ${res.managerAlertsSent} same-day manager alerts sent.`
    );
  };

  const handleJumpLeadershipEscalation = () => {
    const todayStr = state.simulatedNow.split('T')[0];
    const nextWorkDay = nextWorkingDayStr(todayStr);
    const target = `${nextWorkDay}T11:05:00`;
    const res = advanceSimulatedTime(state, target, true);
    setState(res.nextState);
    showToast(
      `Clock set to ${nextWorkDay} 11:05: ${res.leadershipEscalationsSent} leadership escalations triggered.`
    );
  };

  const handleResetDemo = () => {
    const fresh = createInitialState();
    setState(fresh);
    showToast('Reset to initial Friday 14:15 operational baseline.');
  };

  const handleAddTask = (input: {
    name: string;
    description: string;
    ownerName: string;
    ownerEmail: string;
    frequencyDays: number;
    workingDaysOnly: boolean;
    proofType: ProofType;
    dueDate: string;
  }) => {
    setState((prev) => addRecurringTask(prev, input));
    showToast(`Added "${input.name}" to Task_Master.`);
  };

  const handleApplyTestState = (newState: OpsSystemState, label: string) => {
    setState(newState);
    setActiveTab('PENDING');
    showToast(`Loaded scenario from ${label} into live workspace.`);
  };

  const handleUpdateSlaConfig = (config: SLAConfig) => {
    setState((prev) => ({ ...prev, slaConfig: config }));
    showToast('Updated SLA_Config cutoffs and notification recipients.');
  };

  const navItems: {
    id: ActiveTab;
    label: string;
    icon: typeof LayoutList;
    count?: number;
  }[] = [
    { id: 'PENDING', label: 'Employee Pending View', icon: CheckSquare, count: counts.pendingAction },
    { id: 'MANAGER', label: 'Manager Monitor & Ack', icon: ShieldCheck, count: counts.managerAlerts },
    { id: 'MASTER', label: 'Task Master & Log', icon: Table2 },
    { id: 'OUTBOX', label: 'Email Alert Outbox', icon: Mail, count: counts.emails },
    { id: 'TESTS', label: 'Test Suite (1–8)', icon: FlaskConical },
    { id: 'BLUEPRINT', label: 'Sheets & Code.gs', icon: FileCode2 },
  ];

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-6">
        <div className="px-2 pt-1">
          <div className="text-base font-bold text-slate-900 tracking-tight whitespace-nowrap">
            Allo Innoware
          </div>
          <div className="text-xs text-slate-500 mt-0.5">Recurring Ops Tracker</div>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-emerald-50 text-emerald-900'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono tabular-nums text-[11px] text-slate-500">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Time Simulation & SLA Sandbox Controls */}
      <div className="border-t border-slate-200 pt-4 space-y-3">
        <div>
          <div className="text-xs font-medium text-slate-700 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-slate-500" />
            <span>SLA Clock Simulator</span>
          </div>
          <div className="text-xs font-mono tabular-nums text-slate-900 mt-1">
            {formatReadableDateTime(state.simulatedNow)}
          </div>
        </div>

        <div className="space-y-1.5">
          <button
            type="button"
            onClick={handleJumpSameDayAlert}
            className="w-full text-left px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap truncate"
          >
            Jump to 18:35 (Manager Alert)
          </button>
          <button
            type="button"
            onClick={handleJumpLeadershipEscalation}
            className="w-full text-left px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer whitespace-nowrap truncate"
          >
            Jump to +1d 11:05 (Escalation)
          </button>
          <button
            type="button"
            onClick={handleResetDemo}
            className="w-full flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Baseline State</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen overflow-y-auto">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 bg-white h-full border-r border-slate-200 z-10">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              className="absolute top-4 right-4 text-slate-400 hover:text-slate-700 cursor-pointer"
              aria-label="Close navigation"
            >
              <X className="w-4 h-4" />
            </button>
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header */}
        <header className="bg-white border-b border-slate-200 px-6 py-3.5 flex items-center justify-between gap-6 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-slate-500 hidden sm:inline">Allo Innoware Ops</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {TAB_LABELS[activeTab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
              {formatReadableDateTime(state.simulatedNow)}
            </span>
            <button
              type="button"
              onClick={handleRunSweep}
              className="px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Run SLA Sweep
            </button>
          </div>
        </header>

        {/* Feedback Banner */}
        {toastMsg && (
          <div className="bg-slate-900 text-white px-6 py-2.5 text-xs flex items-center justify-between gap-4">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Active Viewport */}
        <main className="flex-1 p-6 max-w-[1280px] w-full mx-auto">
          {activeTab === 'PENDING' && (
            <EmployeePendingView state={state} onCompleteTask={handleCompleteTask} />
          )}
          {activeTab === 'MANAGER' && (
            <ManagerMonitorView
              state={state}
              onAcknowledge={handleAcknowledge}
              onRunSweep={handleRunSweep}
              onUpdateSlaConfig={handleUpdateSlaConfig}
            />
          )}
          {activeTab === 'MASTER' && (
            <TaskMasterAndLogView state={state} onAddTask={handleAddTask} />
          )}
          {activeTab === 'OUTBOX' && (
            <AlertOutboxView
              state={state}
              onAcknowledgeFromEmail={(taskId, cycleNum) =>
                handleAcknowledge(
                  taskId,
                  cycleNum,
                  'Ops Manager',
                  'Acknowledged via 1-Click Email Alert Link'
                )
              }
              onRunSweep={handleRunSweep}
            />
          )}
          {activeTab === 'TESTS' && (
            <TestRunnerView onApplyTestState={handleApplyTestState} />
          )}
          {activeTab === 'BLUEPRINT' && <GoogleSheetsPackageView state={state} />}
        </main>
      </div>
    </div>
  );
}
