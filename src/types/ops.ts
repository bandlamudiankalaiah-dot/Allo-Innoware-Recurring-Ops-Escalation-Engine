export type ProofType = 'WHATSAPP_CHECKIN' | 'TICKET_ID';

export type TaskStatus =
  | 'SCHEDULED'
  | 'DUE_TODAY'
  | 'OVERDUE'
  | 'OVERDUE_ALERTED'
  | 'OVERDUE_ACKED'
  | 'ESCALATED';

export interface SLAConfig {
  cutoffTime: string; // "18:00"
  managerAlertTime: string; // "18:30"
  managerAckDeadlineTime: string; // "10:30" next working day
  leadershipEscalationTime: string; // "11:00" next working day
  managerEmail: string;
  leadershipEmail: string;
}

export interface RecurringTask {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  ownerName: string;
  ownerRole: string;
  ownerEmail: string;
  frequencyDays: number;
  frequencyLabel: string;
  workingDaysOnly: boolean;
  proofType: ProofType;
  expectedCompletion: string;
  proofRequirementLabel: string;
  currentCycle: number;
  dueDate: string; // YYYY-MM-DD
  lastCompletedAt: string | null;
  lastCompletedBy: string | null;
  lastProof: string | null;
}

export interface CycleAlertState {
  cycleKey: string; // e.g. TSK-002_C04
  taskId: string;
  cycleNumber: number;
  managerAlertSentAt: string | null;
  managerAcknowledgedAt: string | null;
  managerAcknowledgedBy: string | null;
  managerActionNote: string | null;
  leadershipEscalatedAt: string | null;
  escalationReason: string | null;
}

export interface CompletionLogEntry {
  logId: string;
  taskId: string;
  taskName: string;
  cycleNumber: number;
  cycleKey: string;
  completedBy: string;
  completedAt: string;
  dueDate: string;
  proofValue: string;
  proofType: ProofType;
  proofChannel: 'Sheet Inline' | 'Daily WhatsApp Check-in' | 'Test Runner';
  timeliness: 'On Time' | 'Late';
  nextDueDateAssigned: string;
}

export interface DispatchedEmail {
  id: string;
  dedupeKey: string; // e.g. MGR_TSK-002_C04 or LDR_TSK-002_C04
  tier: 'MANAGER_ALERT' | 'LEADERSHIP_ESCALATION';
  to: string;
  cc?: string;
  subject: string;
  body: string;
  sentAt: string;
  taskId: string;
  cycleKey: string;
  acknowledgedAt: string | null;
}

export interface OpsSystemState {
  simulatedNow: string; // ISO local datetime string YYYY-MM-DDTHH:mm:ss
  slaConfig: SLAConfig;
  tasks: RecurringTask[];
  cycleAlerts: Record<string, CycleAlertState>;
  completionLogs: CompletionLogEntry[];
  dispatchedEmails: DispatchedEmail[];
  sweepRunCount: number;
  lastSweepSummary: {
    ranAt: string;
    managerAlertsSent: number;
    leadershipEscalationsSent: number;
    duplicatesPrevented: number;
  } | null;
}

export interface SweepResult {
  nextState: OpsSystemState;
  managerAlertsSent: number;
  leadershipEscalationsSent: number;
  duplicatesPrevented: number;
}

export type TestCaseId =
  | 'TEST_1'
  | 'TEST_2'
  | 'TEST_3'
  | 'TEST_4'
  | 'TEST_5'
  | 'TEST_6'
  | 'TEST_7'
  | 'TEST_8';

export interface TestExecutionReport {
  id: TestCaseId;
  passed: boolean;
  executedAt: string;
  summary: string;
  assertions: { label: string; passed: boolean; detail: string }[];
}
