import {
  CompletionLogEntry,
  CycleAlertState,
  DispatchedEmail,
  OpsSystemState,
  ProofType,
  RecurringTask,
  SLAConfig,
  SweepResult,
  TaskStatus,
} from '../types/ops';

export const INITIAL_SIMULATED_NOW = '2026-12-11T14:15:00'; // Friday, Dec 11, 2026 · 14:15

export const DEFAULT_SLA_CONFIG: SLAConfig = {
  cutoffTime: '18:00',
  managerAlertTime: '18:30',
  managerAckDeadlineTime: '10:30',
  leadershipEscalationTime: '11:00',
  managerEmail: 'ops.manager@alloinnoware.com',
  leadershipEmail: 'hr.ops.allo@gmail.com',
};

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function formatCycleKey(taskId: string, cycleNumber: number): string {
  return `${taskId}_C${pad2(cycleNumber)}`;
}

export function parseLocalDateTime(iso: string): Date {
  // Parse YYYY-MM-DDTHH:mm:ss cleanly as local time
  const [datePart, timePart = '00:00:00'] = iso.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm, ss = 0] = timePart.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, ss);
}

export function toIsoLocal(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(date.getHours())}:${pad2(date.getMinutes())}:${pad2(date.getSeconds())}`;
}

export function toDateOnly(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function addDaysToDateStr(dateStr: string, days: number): string {
  const d = parseLocalDateTime(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + days);
  return toDateOnly(d);
}

export function nextWorkingDayStr(dateStr: string): string {
  const d = parseLocalDateTime(`${dateStr}T12:00:00`);
  d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) {
    d.setDate(d.getDate() + 1);
  }
  return toDateOnly(d);
}

export function computeNextDueDate(
  currentDueDate: string,
  completedAtIso: string,
  frequencyDays: number,
  workingDaysOnly: boolean
): string {
  const completedDateStr = completedAtIso.split('T')[0];
  const anchorDate = completedDateStr > currentDueDate ? completedDateStr : currentDueDate;

  if (frequencyDays === 1 && workingDaysOnly) {
    return nextWorkingDayStr(anchorDate);
  }

  let next = addDaysToDateStr(anchorDate, frequencyDays);
  if (workingDaysOnly) {
    const d = parseLocalDateTime(`${next}T12:00:00`);
    while (d.getDay() === 0 || d.getDay() === 6) {
      d.setDate(d.getDate() + 1);
    }
    next = toDateOnly(d);
  }
  return next;
}

export function getCycleThresholds(dueDate: string, sla: SLAConfig) {
  const nextWorkDay = nextWorkingDayStr(dueDate);
  return {
    dueCutoffIso: `${dueDate}T${sla.cutoffTime}:00`,
    managerAlertIso: `${dueDate}T${sla.managerAlertTime}:00`,
    managerAckDeadlineIso: `${nextWorkDay}T${sla.managerAckDeadlineTime}:00`,
    leadershipEscalationIso: `${nextWorkDay}T${sla.leadershipEscalationTime}:00`,
  };
}

export function getTaskStatus(
  task: RecurringTask,
  simulatedNow: string,
  sla: SLAConfig,
  alertState?: CycleAlertState
): TaskStatus {
  const nowDate = parseLocalDateTime(simulatedNow);
  const currentDateStr = simulatedNow.split('T')[0];
  const thresholds = getCycleThresholds(task.dueDate, sla);
  const cutoffDate = parseLocalDateTime(thresholds.dueCutoffIso);

  if (alertState?.leadershipEscalatedAt) {
    return 'ESCALATED';
  }
  if (nowDate.getTime() > cutoffDate.getTime()) {
    if (alertState?.managerAcknowledgedAt) {
      return 'OVERDUE_ACKED';
    }
    if (alertState?.managerAlertSentAt) {
      return 'OVERDUE_ALERTED';
    }
    return 'OVERDUE';
  }
  if (task.dueDate <= currentDateStr) {
    return 'DUE_TODAY';
  }
  return 'SCHEDULED';
}

export function formatReadableDateTime(iso: string): string {
  const d = parseLocalDateTime(iso);
  return d.toLocaleString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatReadableDate(dateStr: string): string {
  const d = parseLocalDateTime(`${dateStr}T12:00:00`);
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function createInitialState(): OpsSystemState {
  const tasks: RecurringTask[] = [
    {
      id: 'TSK-001',
      name: 'Daily Operations Update',
      description: 'Share end-of-day dispatch, blocker summary, and floor readiness update in the Ops WhatsApp group.',
      ownerId: 'EMP-A',
      ownerName: 'Employee A (Ananya Rao)',
      ownerRole: 'Operations Coordinator',
      ownerEmail: 'ananya.rao@alloinnoware.com',
      frequencyDays: 1,
      frequencyLabel: 'Daily (Working Days)',
      workingDaysOnly: true,
      proofType: 'WHATSAPP_CHECKIN',
      expectedCompletion: 'Required each working day by 18:00',
      proofRequirementLabel: 'WhatsApp Check-in Confirmation',
      currentCycle: 12,
      dueDate: '2026-12-11',
      lastCompletedAt: '2026-12-10T17:42:00',
      lastCompletedBy: 'Employee A (Ananya Rao)',
      lastProof: 'WA-GRP: All 14 dispatches cleared; 0 blockers',
    },
    {
      id: 'TSK-002',
      name: 'Portal Task A',
      description: 'Reconcile weekly vendor invoices on the Ops Portal and record the resolved portal ticket reference.',
      ownerId: 'EMP-B',
      ownerName: 'Employee B (Rohan Verma)',
      ownerRole: 'Vendor Operations',
      ownerEmail: 'rohan.verma@alloinnoware.com',
      frequencyDays: 7,
      frequencyLabel: 'Every 7 Days',
      workingDaysOnly: false,
      proofType: 'TICKET_ID',
      expectedCompletion: 'Complete task and update ticket',
      proofRequirementLabel: 'Ticket ID (e.g. PORTAL-4821)',
      currentCycle: 4,
      dueDate: '2026-12-11',
      lastCompletedAt: '2026-12-04T16:20:00',
      lastCompletedBy: 'Employee B (Rohan Verma)',
      lastProof: 'PORTAL-4790',
    },
    {
      id: 'TSK-003',
      name: 'Portal Task B',
      description: 'Audit bi-weekly warehouse SLA compliance logs on the internal portal and submit audit ticket.',
      ownerId: 'EMP-C',
      ownerName: 'Employee C (Meera Nair)',
      ownerRole: 'Quality & Compliance',
      ownerEmail: 'meera.nair@alloinnoware.com',
      frequencyDays: 15,
      frequencyLabel: 'Every 15 Days',
      workingDaysOnly: false,
      proofType: 'TICKET_ID',
      expectedCompletion: 'Complete task and update ticket',
      proofRequirementLabel: 'Ticket ID (e.g. PORTAL-5104)',
      currentCycle: 3,
      dueDate: '2026-12-14',
      lastCompletedAt: '2026-11-29T15:10:00',
      lastCompletedBy: 'Employee C (Meera Nair)',
      lastProof: 'PORTAL-4612',
    },
    {
      id: 'TSK-004',
      name: 'Portal Task C',
      description: 'Complete monthly inventory shrinkage & asset calibration review in the portal and attach ticket ID.',
      ownerId: 'EMP-D',
      ownerName: 'Employee D (Kabir Shah)',
      ownerRole: 'Inventory Systems',
      ownerEmail: 'kabir.shah@alloinnoware.com',
      frequencyDays: 30,
      frequencyLabel: 'Every 30 Days',
      workingDaysOnly: false,
      proofType: 'TICKET_ID',
      expectedCompletion: 'Complete task and update ticket',
      proofRequirementLabel: 'Ticket ID (e.g. PORTAL-5390)',
      currentCycle: 2,
      dueDate: '2026-12-18',
      lastCompletedAt: '2026-11-18T17:05:00',
      lastCompletedBy: 'Employee D (Kabir Shah)',
      lastProof: 'PORTAL-4408',
    },
  ];

  const completionLogs: CompletionLogEntry[] = [
    {
      logId: 'LOG-1001',
      taskId: 'TSK-001',
      taskName: 'Daily Operations Update',
      cycleNumber: 11,
      cycleKey: 'TSK-001_C11',
      completedBy: 'Employee A (Ananya Rao)',
      completedAt: '2026-12-10T17:42:00',
      dueDate: '2026-12-10',
      proofValue: 'WA-GRP: All 14 dispatches cleared; 0 blockers',
      proofType: 'WHATSAPP_CHECKIN',
      proofChannel: 'Daily WhatsApp Check-in',
      timeliness: 'On Time',
      nextDueDateAssigned: '2026-12-11',
    },
    {
      logId: 'LOG-1002',
      taskId: 'TSK-002',
      taskName: 'Portal Task A',
      cycleNumber: 3,
      cycleKey: 'TSK-002_C03',
      completedBy: 'Employee B (Rohan Verma)',
      completedAt: '2026-12-04T16:20:00',
      dueDate: '2026-12-04',
      proofValue: 'PORTAL-4790',
      proofType: 'TICKET_ID',
      proofChannel: 'Sheet Inline',
      timeliness: 'On Time',
      nextDueDateAssigned: '2026-12-11',
    },
    {
      logId: 'LOG-1003',
      taskId: 'TSK-003',
      taskName: 'Portal Task B',
      cycleNumber: 2,
      cycleKey: 'TSK-003_C02',
      completedBy: 'Employee C (Meera Nair)',
      completedAt: '2026-11-29T15:10:00',
      dueDate: '2026-11-29',
      proofValue: 'PORTAL-4612',
      proofType: 'TICKET_ID',
      proofChannel: 'Sheet Inline',
      timeliness: 'On Time',
      nextDueDateAssigned: '2026-12-14',
    },
    {
      logId: 'LOG-1004',
      taskId: 'TSK-004',
      taskName: 'Portal Task C',
      cycleNumber: 1,
      cycleKey: 'TSK-004_C01',
      completedBy: 'Employee D (Kabir Shah)',
      completedAt: '2026-11-18T17:05:00',
      dueDate: '2026-11-18',
      proofValue: 'PORTAL-4408',
      proofType: 'TICKET_ID',
      proofChannel: 'Sheet Inline',
      timeliness: 'On Time',
      nextDueDateAssigned: '2026-12-18',
    },
  ];

  return {
    simulatedNow: INITIAL_SIMULATED_NOW,
    slaConfig: DEFAULT_SLA_CONFIG,
    tasks,
    cycleAlerts: {},
    completionLogs,
    dispatchedEmails: [],
    sweepRunCount: 0,
    lastSweepSummary: null,
  };
}

export function completeTaskCycle(
  state: OpsSystemState,
  taskId: string,
  proofValue: string,
  channel: 'Sheet Inline' | 'Daily WhatsApp Check-in' | 'Test Runner' = 'Sheet Inline',
  actorOverride?: string
): { nextState: OpsSystemState; logEntry: CompletionLogEntry; updatedTask: RecurringTask } {
  const trimmedProof = proofValue.trim();
  if (!trimmedProof) {
    throw new Error('Completion proof or Ticket ID is required.');
  }

  const taskIndex = state.tasks.findIndex((t) => t.id === taskId);
  if (taskIndex === -1) {
    throw new Error(`Task ${taskId} not found.`);
  }

  const task = state.tasks[taskIndex];
  const cycleKey = formatCycleKey(task.id, task.currentCycle);
  const thresholds = getCycleThresholds(task.dueDate, state.slaConfig);
  const completedAt = state.simulatedNow;
  const isLate =
    parseLocalDateTime(completedAt).getTime() >
    parseLocalDateTime(thresholds.dueCutoffIso).getTime();

  const nextDueDate = computeNextDueDate(
    task.dueDate,
    completedAt,
    task.frequencyDays,
    task.workingDaysOnly
  );

  const actor = actorOverride || task.ownerName;
  const logEntry: CompletionLogEntry = {
    logId: `LOG-${1001 + state.completionLogs.length}`,
    taskId: task.id,
    taskName: task.name,
    cycleNumber: task.currentCycle,
    cycleKey,
    completedBy: actor,
    completedAt,
    dueDate: task.dueDate,
    proofValue: trimmedProof,
    proofType: task.proofType,
    proofChannel: channel,
    timeliness: isLate ? 'Late' : 'On Time',
    nextDueDateAssigned: nextDueDate,
  };

  const updatedTask: RecurringTask = {
    ...task,
    currentCycle: task.currentCycle + 1,
    dueDate: nextDueDate,
    lastCompletedAt: completedAt,
    lastCompletedBy: actor,
    lastProof: trimmedProof,
  };

  const nextTasks = [...state.tasks];
  nextTasks[taskIndex] = updatedTask;

  // Mark any open manager alert email for this cycle as resolved in spirit (kept in audit log)
  const nextState: OpsSystemState = {
    ...state,
    tasks: nextTasks,
    completionLogs: [logEntry, ...state.completionLogs],
  };

  return { nextState, logEntry, updatedTask };
}

export function acknowledgeManagerAlert(
  state: OpsSystemState,
  taskId: string,
  cycleNumber: number,
  managerName: string,
  actionNote: string
): OpsSystemState {
  const cycleKey = formatCycleKey(taskId, cycleNumber);
  const existingAlert = state.cycleAlerts[cycleKey] || {
    cycleKey,
    taskId,
    cycleNumber,
    managerAlertSentAt: null,
    managerAcknowledgedAt: null,
    managerAcknowledgedBy: null,
    managerActionNote: null,
    leadershipEscalatedAt: null,
    escalationReason: null,
  };

  const updatedAlert: CycleAlertState = {
    ...existingAlert,
    managerAcknowledgedAt: state.simulatedNow,
    managerAcknowledgedBy: managerName,
    managerActionNote: actionNote.trim() || 'Reviewed pending item and followed up with assignee.',
  };

  const nextEmails = state.dispatchedEmails.map((em) =>
    em.cycleKey === cycleKey && em.tier === 'MANAGER_ALERT'
      ? { ...em, acknowledgedAt: state.simulatedNow }
      : em
  );

  return {
    ...state,
    cycleAlerts: {
      ...state.cycleAlerts,
      [cycleKey]: updatedAlert,
    },
    dispatchedEmails: nextEmails,
  };
}

export function runAutomationSweep(state: OpsSystemState): SweepResult {
  const nowMs = parseLocalDateTime(state.simulatedNow).getTime();
  const nextCycleAlerts: Record<string, CycleAlertState> = { ...state.cycleAlerts };
  const nextEmails: DispatchedEmail[] = [...state.dispatchedEmails];

  let managerAlertsSent = 0;
  let leadershipEscalationsSent = 0;
  let duplicatesPrevented = 0;

  const existingDedupeKeys = new Set(nextEmails.map((e) => e.dedupeKey));

  for (const task of state.tasks) {
    const cycleKey = formatCycleKey(task.id, task.currentCycle);
    const thresholds = getCycleThresholds(task.dueDate, state.slaConfig);
    const mgrAlertMs = parseLocalDateTime(thresholds.managerAlertIso).getTime();
    const ldrEscalateMs = parseLocalDateTime(thresholds.leadershipEscalationIso).getTime();

    const currentAlert: CycleAlertState = nextCycleAlerts[cycleKey] || {
      cycleKey,
      taskId: task.id,
      cycleNumber: task.currentCycle,
      managerAlertSentAt: null,
      managerAcknowledgedAt: null,
      managerAcknowledgedBy: null,
      managerActionNote: null,
      leadershipEscalatedAt: null,
      escalationReason: null,
    };

    // Tier 1: Same-Day Manager Alert
    if (nowMs >= mgrAlertMs) {
      const mgrDedupeKey = `MGR_${cycleKey}`;
      if (currentAlert.managerAlertSentAt || existingDedupeKeys.has(mgrDedupeKey)) {
        duplicatesPrevented += 1;
      } else {
        const email: DispatchedEmail = {
          id: `EML-${101 + nextEmails.length}`,
          dedupeKey: mgrDedupeKey,
          tier: 'MANAGER_ALERT',
          to: state.slaConfig.managerEmail,
          cc: task.ownerEmail,
          subject: `[Action Required · Same-Day SLA] ${task.name} (${task.id}) pending for ${task.ownerName}`,
          body: [
            `Recurring Task Pending Past ${state.slaConfig.cutoffTime} Cutoff`,
            `----------------------------------------------------`,
            `Task: ${task.name} (${task.id} · Cycle #${task.currentCycle})`,
            `Assigned To: ${task.ownerName}`,
            `Due Date: ${task.dueDate} at ${state.slaConfig.cutoffTime}`,
            `Required Proof: ${task.proofRequirementLabel}`,
            ``,
            `Manager Action Required:`,
            `1. Acknowledge this alert in Manager_Monitor (or via 1-click Web App Ack link) before ${thresholds.managerAckDeadlineIso.replace('T', ' ')}.`,
            `2. Ensure ${task.ownerName} completes the task before ${thresholds.leadershipEscalationIso.replace('T', ' ')}.`,
            ``,
            `If unresolved or unacknowledged by ${state.slaConfig.leadershipEscalationTime} next working day, Leadership Escalation triggers automatically.`,
          ].join('\n'),
          sentAt: state.simulatedNow,
          taskId: task.id,
          cycleKey,
          acknowledgedAt: null,
        };
        nextEmails.unshift(email);
        existingDedupeKeys.add(mgrDedupeKey);
        currentAlert.managerAlertSentAt = state.simulatedNow;
        managerAlertsSent += 1;
      }
    }

    // Tier 2: Leadership Escalation
    if (nowMs >= ldrEscalateMs) {
      const ldrDedupeKey = `LDR_${cycleKey}`;
      if (currentAlert.leadershipEscalatedAt || existingDedupeKeys.has(ldrDedupeKey)) {
        duplicatesPrevented += 1;
      } else {
        const reason = !currentAlert.managerAcknowledgedAt
          ? `Task unresolved past ${state.slaConfig.leadershipEscalationTime} SLA AND Manager failed to acknowledge alert by ${state.slaConfig.managerAckDeadlineTime}.`
          : `Manager acknowledged at ${formatReadableDateTime(currentAlert.managerAcknowledgedAt)}, but task remains incomplete past ${state.slaConfig.leadershipEscalationTime} Leadership SLA.`;

        const email: DispatchedEmail = {
          id: `EML-${101 + nextEmails.length}`,
          dedupeKey: ldrDedupeKey,
          tier: 'LEADERSHIP_ESCALATION',
          to: state.slaConfig.leadershipEmail,
          cc: `${state.slaConfig.managerEmail}, ${task.ownerEmail}`,
          subject: `[LEADERSHIP ESCALATION] ${task.name} (${task.id}) unresolved past SLA — ${task.ownerName}`,
          body: [
            `Tier-2 Leadership Escalation Notice`,
            `----------------------------------------------------`,
            `Task: ${task.name} (${task.id} · Cycle #${task.currentCycle})`,
            `Assigned To: ${task.ownerName}`,
            `Original Due Cutoff: ${task.dueDate} at ${state.slaConfig.cutoffTime}`,
            `Manager Alert Sent: ${currentAlert.managerAlertSentAt ? formatReadableDateTime(currentAlert.managerAlertSentAt) : 'Triggered in sweep'}`,
            `Manager Acknowledged: ${currentAlert.managerAcknowledgedAt ? `Yes (${formatReadableDateTime(currentAlert.managerAcknowledgedAt)})` : 'NO — Missed 10:30 AM Deadline'}`,
            ``,
            `Escalation Reason: ${reason}`,
            `Required Proof Still Missing: ${task.proofRequirementLabel}`,
          ].join('\n'),
          sentAt: state.simulatedNow,
          taskId: task.id,
          cycleKey,
          acknowledgedAt: null,
        };
        nextEmails.unshift(email);
        existingDedupeKeys.add(ldrDedupeKey);
        currentAlert.leadershipEscalatedAt = state.simulatedNow;
        currentAlert.escalationReason = reason;
        leadershipEscalationsSent += 1;
      }
    }

    nextCycleAlerts[cycleKey] = currentAlert;
  }

  const nextState: OpsSystemState = {
    ...state,
    cycleAlerts: nextCycleAlerts,
    dispatchedEmails: nextEmails,
    sweepRunCount: state.sweepRunCount + 1,
    lastSweepSummary: {
      ranAt: state.simulatedNow,
      managerAlertsSent,
      leadershipEscalationsSent,
      duplicatesPrevented,
    },
  };

  return {
    nextState,
    managerAlertsSent,
    leadershipEscalationsSent,
    duplicatesPrevented,
  };
}

export function advanceSimulatedTime(
  state: OpsSystemState,
  targetIso: string,
  autoSweep = true
): SweepResult {
  const updatedState: OpsSystemState = {
    ...state,
    simulatedNow: targetIso,
  };
  if (!autoSweep) {
    return {
      nextState: updatedState,
      managerAlertsSent: 0,
      leadershipEscalationsSent: 0,
      duplicatesPrevented: 0,
    };
  }
  return runAutomationSweep(updatedState);
}

export function addRecurringTask(
  state: OpsSystemState,
  input: {
    name: string;
    description: string;
    ownerName: string;
    ownerEmail: string;
    frequencyDays: number;
    workingDaysOnly: boolean;
    proofType: ProofType;
    dueDate: string;
  }
): OpsSystemState {
  const nextNum = state.tasks.length + 1;
  const id = `TSK-${String(nextNum).padStart(3, '0')}`;
  const frequencyLabel =
    input.frequencyDays === 1
      ? input.workingDaysOnly
        ? 'Daily (Working Days)'
        : 'Daily'
      : `Every ${input.frequencyDays} Days`;

  const newTask: RecurringTask = {
    id,
    name: input.name.trim(),
    description: input.description.trim() || 'Recurring operational checklist item.',
    ownerId: `EMP-${nextNum}`,
    ownerName: input.ownerName.trim(),
    ownerRole: 'Operations Team',
    ownerEmail: input.ownerEmail.trim() || 'ops@alloinnoware.com',
    frequencyDays: input.frequencyDays,
    frequencyLabel,
    workingDaysOnly: input.workingDaysOnly,
    proofType: input.proofType,
    expectedCompletion:
      input.proofType === 'WHATSAPP_CHECKIN'
        ? `Required every ${input.frequencyDays === 1 ? 'working day' : `${input.frequencyDays} days`} by ${state.slaConfig.cutoffTime}`
        : 'Complete task and update ticket',
    proofRequirementLabel:
      input.proofType === 'WHATSAPP_CHECKIN'
        ? 'WhatsApp Check-in Confirmation'
        : 'Ticket ID (e.g. PORTAL-XXXX)',
    currentCycle: 1,
    dueDate: input.dueDate,
    lastCompletedAt: null,
    lastCompletedBy: null,
    lastProof: null,
  };

  return {
    ...state,
    tasks: [...state.tasks, newTask],
  };
}
