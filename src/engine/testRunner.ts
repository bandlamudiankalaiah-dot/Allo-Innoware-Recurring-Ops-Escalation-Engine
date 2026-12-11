import {
  acknowledgeManagerAlert,
  advanceSimulatedTime,
  completeTaskCycle,
  createInitialState,
  formatCycleKey,
  getCycleThresholds,
  getTaskStatus,
  runAutomationSweep,
} from './opsEngine';
import { OpsSystemState, TestCaseId, TestExecutionReport } from '../types/ops';

export interface TestCaseMeta {
  id: TestCaseId;
  number: string;
  title: string;
  objective: string;
  expectedOutcome: string;
}

export const TEST_CASES_META: TestCaseMeta[] = [
  {
    id: 'TEST_1',
    number: 'Test 1',
    title: 'Recurring Cycle Auto-Advancement',
    objective: 'Complete a 7-day task (Portal Task A) and verify the current cycle closes while Cycle N+1 opens automatically.',
    expectedOutcome: 'Cycle #4 logs to Completion_Log; Task_Master advances to Cycle #5 with Next Due Date = +7 days (2026-12-18).',
  },
  {
    id: 'TEST_2',
    number: 'Test 2',
    title: 'Single-Point Employee Update',
    objective: 'Enter a Ticket ID once in Employee_Pending_View and confirm Task_Master and Completion_Log update atomically.',
    expectedOutcome: 'Zero duplicate entry needed; Ticket ID PORTAL-4821, timestamp, and Employee B are recorded in one action.',
  },
  {
    id: 'TEST_3',
    number: 'Test 3',
    title: 'Daily Task Without Ticket ID',
    objective: 'Record Daily Operations Update (WhatsApp group update) on Friday and verify weekend-aware working-day rollover.',
    expectedOutcome: 'WhatsApp check-in proof closes Cycle #12; next due date skips Sat/Sun and schedules Monday 2026-12-14.',
  },
  {
    id: 'TEST_4',
    number: 'Test 4',
    title: 'Same-Day Manager Alert',
    objective: 'Simulate clock passing 18:30 on due date with incomplete tasks and trigger automated email sweep.',
    expectedOutcome: 'Manager receives same-day email at 18:35 identifying exact pending employees, tasks, and 1-click Ack link.',
  },
  {
    id: 'TEST_5',
    number: 'Test 5',
    title: 'Manager Acknowledgement & Resolution Tracking',
    objective: 'Manager acknowledges the alert and adds a follow-up note; verify system tracks both Ack state and subsequent task completion.',
    expectedOutcome: 'Status moves to Overdue · Manager Acked; later Ticket ID submission resolves the cycle cleanly.',
  },
  {
    id: 'TEST_6',
    number: 'Test 6',
    title: 'Automated Leadership Escalation',
    objective: 'Simulate unresolved task (or missing Manager Ack) past 11:00 AM next working day SLA.',
    expectedOutcome: 'Tier-2 Leadership Escalation email dispatches automatically to hr.ops.allo@gmail.com with exact breach cause.',
  },
  {
    id: 'TEST_7',
    number: 'Test 7',
    title: 'SLA Timing & Grace Buffer Verification',
    objective: 'Validate 30-min EOD grace window (18:10 produces 0 alerts) and Friday-to-Monday working-day escalation window.',
    expectedOutcome: 'Zero premature emails during 18:00–18:30 grace window; overnight/weekend-safe escalation at Mon 11:00.',
  },
  {
    id: 'TEST_8',
    number: 'Test 8',
    title: 'Idempotency & Zero Duplicate Alerts',
    objective: 'Run the automation sweep 4 consecutive times in the same overdue window.',
    expectedOutcome: 'Run #1 sends alerts once; Runs #2–4 dispatch 0 emails and block duplicates via Cycle_Key lock.',
  },
];

export function executeTestCase(id: TestCaseId): {
  report: TestExecutionReport;
  resultingState: OpsSystemState;
} {
  const base = createInitialState();
  const executedAt = new Date().toISOString();

  switch (id) {
    case 'TEST_1': {
      const { nextState, logEntry, updatedTask } = completeTaskCycle(
        base,
        'TSK-002',
        'PORTAL-4821',
        'Sheet Inline'
      );
      const assertions = [
        {
          label: 'Cycle #4 closed in Completion_Log',
          passed: logEntry.cycleKey === 'TSK-002_C04' && logEntry.proofValue === 'PORTAL-4821',
          detail: `Logged ${logEntry.logId} for ${logEntry.cycleKey}`,
        },
        {
          label: 'Current cycle incremented automatically',
          passed: updatedTask.currentCycle === 5,
          detail: `Cycle 4 -> Cycle ${updatedTask.currentCycle}`,
        },
        {
          label: 'Next due date calculated (+7 days)',
          passed: updatedTask.dueDate === '2026-12-18',
          detail: `2026-12-11 -> ${updatedTask.dueDate}`,
        },
      ];
      return {
        report: {
          id,
          passed: assertions.every((a) => a.passed),
          executedAt,
          summary: 'Completed Portal Task A (Cycle #4); automatically opened Cycle #5 due 2026-12-18.',
          assertions,
        },
        resultingState: nextState,
      };
    }

    case 'TEST_2': {
      const { nextState, logEntry, updatedTask } = completeTaskCycle(
        base,
        'TSK-002',
        'PORTAL-5092',
        'Sheet Inline'
      );
      const newStatus = getTaskStatus(
        updatedTask,
        nextState.simulatedNow,
        nextState.slaConfig,
        nextState.cycleAlerts[formatCycleKey(updatedTask.id, updatedTask.currentCycle)]
      );
      const assertions = [
        {
          label: 'Single action captured proof & actor',
          passed: logEntry.proofChannel === 'Sheet Inline' && logEntry.completedBy.includes('Employee B'),
          detail: `${logEntry.completedBy} via ${logEntry.proofChannel}`,
        },
        {
          label: 'Master sheet updated without second entry',
          passed: updatedTask.lastProof === 'PORTAL-5092' && nextState.completionLogs.length === 5,
          detail: `Task_Master.lastProof = ${updatedTask.lastProof}`,
        },
        {
          label: 'Task cleared from Pending Today view',
          passed: newStatus === 'SCHEDULED',
          detail: `Status transitioned to ${newStatus} (Due ${updatedTask.dueDate})`,
        },
      ];
      return {
        report: {
          id,
          passed: assertions.every((a) => a.passed),
          executedAt,
          summary: 'Single-point update in Employee_Pending_View atomically updated Task_Master and Completion_Log.',
          assertions,
        },
        resultingState: nextState,
      };
    }

    case 'TEST_3': {
      const { nextState, logEntry, updatedTask } = completeTaskCycle(
        base,
        'TSK-001',
        'WA-GRP: 18 dispatches closed, zero floor blockers',
        'Daily WhatsApp Check-in'
      );
      const assertions = [
        {
          label: 'Daily proof recorded without Ticket ID',
          passed: logEntry.proofType === 'WHATSAPP_CHECKIN' && logEntry.proofValue.startsWith('WA-GRP:'),
          detail: logEntry.proofValue,
        },
        {
          label: 'Cycle incremented cleanly',
          passed: updatedTask.currentCycle === 13,
          detail: `Cycle 12 -> Cycle ${updatedTask.currentCycle}`,
        },
        {
          label: 'Weekend skipped (Fri Dec 11 -> Mon Dec 14)',
          passed: updatedTask.dueDate === '2026-12-14',
          detail: `Next Working Day Due Date: ${updatedTask.dueDate}`,
        },
      ];
      return {
        report: {
          id,
          passed: assertions.every((a) => a.passed),
          executedAt,
          summary: 'Daily Operations Update recorded via WhatsApp Check-in; Friday closure rolled cleanly to Monday.',
          assertions,
        },
        resultingState: nextState,
      };
    }

    case 'TEST_4': {
      const sweep = advanceSimulatedTime(base, '2026-12-11T18:35:00', true);
      const mgrEmails = sweep.nextState.dispatchedEmails.filter((e) => e.tier === 'MANAGER_ALERT');
      const assertions = [
        {
          label: 'Same-day manager alerts dispatched at 18:35',
          passed: sweep.managerAlertsSent === 2 && mgrEmails.length === 2,
          detail: `${sweep.managerAlertsSent} same-day alerts sent (TSK-001, TSK-002)`,
        },
        {
          label: 'Sent on exact due date (2026-12-11)',
          passed: mgrEmails.every((e) => e.sentAt.startsWith('2026-12-11')),
          detail: `Dispatched at ${mgrEmails[0]?.sentAt}`,
        },
        {
          label: 'Zero premature leadership escalations',
          passed: sweep.leadershipEscalationsSent === 0,
          detail: 'Leadership escalation held until next working day 11:00 AM',
        },
      ];
      return {
        report: {
          id,
          passed: assertions.every((a) => a.passed),
          executedAt,
          summary: 'Clock advanced to 18:35; same-day Manager Alert emails sent for Employee A and Employee B.',
          assertions,
        },
        resultingState: sweep.nextState,
      };
    }

    case 'TEST_5': {
      const afterAlert = advanceSimulatedTime(base, '2026-12-11T18:35:00', true).nextState;
      const afterAck = acknowledgeManagerAlert(
        afterAlert,
        'TSK-002',
        4,
        'Ops Manager',
        'Followed up with Employee B on WhatsApp; portal ticket queued for 09:30 AM.'
      );
      const ackedTask = afterAck.tasks.find((t) => t.id === 'TSK-002')!;
      const ackStatus = getTaskStatus(
        ackedTask,
        afterAck.simulatedNow,
        afterAck.slaConfig,
        afterAck.cycleAlerts['TSK-002_C04']
      );
      const afterLateComplete = completeTaskCycle(afterAck, 'TSK-002', 'PORTAL-4855', 'Sheet Inline');
      const assertions = [
        {
          label: 'Manager acknowledgement captured with timestamp & note',
          passed: Boolean(afterAck.cycleAlerts['TSK-002_C04']?.managerAcknowledgedAt),
          detail: `Acked at ${afterAck.cycleAlerts['TSK-002_C04']?.managerAcknowledgedAt}`,
        },
        {
          label: 'Status reflects Manager Acked state',
          passed: ackStatus === 'OVERDUE_ACKED',
          detail: `Derived status: ${ackStatus}`,
        },
        {
          label: 'Subsequent completion closes cycle & records Late timeliness',
          passed:
            afterLateComplete.logEntry.timeliness === 'Late' &&
            afterLateComplete.updatedTask.currentCycle === 5,
          detail: `Logged ${afterLateComplete.logEntry.proofValue} (${afterLateComplete.logEntry.timeliness}); Cycle #5 active`,
        },
      ];
      return {
        report: {
          id,
          passed: assertions.every((a) => a.passed),
          executedAt,
          summary: 'Manager acknowledged TSK-002 alert; system tracked review state and closed cycle upon late ticket entry.',
          assertions,
        },
        resultingState: afterLateComplete.nextState,
      };
    }

    case 'TEST_6': {
      const afterAlert = advanceSimulatedTime(base, '2026-12-11T18:35:00', true).nextState;
      const afterAck = acknowledgeManagerAlert(
        afterAlert,
        'TSK-002',
        4,
        'Ops Manager',
        'Pinged Employee B; waiting on vendor portal response.'
      );
      // Advance to Monday 11:05 AM (past 11:00 SLA) with both still incomplete
      const escalated = advanceSimulatedTime(afterAck, '2026-12-14T11:05:00', true);
      const ldrEmails = escalated.nextState.dispatchedEmails.filter(
        (e) => e.tier === 'LEADERSHIP_ESCALATION'
      );
      const tsk1Alert = escalated.nextState.cycleAlerts['TSK-001_C12'];
      const tsk2Alert = escalated.nextState.cycleAlerts['TSK-002_C04'];
      const assertions = [
        {
          label: 'Leadership escalations dispatched at Mon 11:05 AM',
          passed: escalated.leadershipEscalationsSent === 2 && ldrEmails.length === 2,
          detail: `${escalated.leadershipEscalationsSent} escalation emails sent to ${escalated.nextState.slaConfig.leadershipEmail}`,
        },
        {
          label: 'Unacknowledged task cites missing Manager Ack',
          passed: Boolean(tsk1Alert?.escalationReason?.includes('failed to acknowledge')),
          detail: tsk1Alert?.escalationReason || '',
        },
        {
          label: 'Acknowledged but unresolved task still escalates',
          passed: Boolean(tsk2Alert?.escalationReason?.includes('Manager acknowledged')),
          detail: tsk2Alert?.escalationReason || '',
        },
      ];
      return {
        report: {
          id,
          passed: assertions.every((a) => a.passed),
          executedAt,
          summary: 'Both unresolved and unacknowledged tasks escalated to Leadership automatically at Mon 11:05 AM.',
          assertions,
        },
        resultingState: escalated.nextState,
      };
    }

    case 'TEST_7': {
      // Check grace window at 18:10 (should send 0 alerts)
      const graceSweep = advanceSimulatedTime(base, '2026-12-11T18:10:00', true);
      const thresholds = getCycleThresholds('2026-12-11', base.slaConfig);
      const assertions = [
        {
          label: '30-min EOD grace window (18:00 -> 18:30) blocks premature alerts',
          passed: graceSweep.managerAlertsSent === 0,
          detail: `At 18:10: ${graceSweep.managerAlertsSent} alerts sent`,
        },
        {
          label: 'Same-day Manager Alert scheduled at 18:30',
          passed: thresholds.managerAlertIso === '2026-12-11T18:30:00',
          detail: thresholds.managerAlertIso,
        },
        {
          label: 'Weekend-safe Leadership SLA lands on Monday 11:00',
          passed: thresholds.leadershipEscalationIso === '2026-12-14T11:00:00',
          detail: `Friday cutoff escalates Monday ${thresholds.leadershipEscalationIso}`,
        },
      ];
      return {
        report: {
          id,
          passed: assertions.every((a) => a.passed),
          executedAt,
          summary: 'Verified 30-min grace buffer, same-day 18:30 alert threshold, and weekend-safe Monday 11:00 escalation.',
          assertions,
        },
        resultingState: graceSweep.nextState,
      };
    }

    case 'TEST_8': {
      const moved = advanceSimulatedTime(base, '2026-12-11T18:35:00', false).nextState;
      const run1 = runAutomationSweep(moved);
      const run2 = runAutomationSweep(run1.nextState);
      const run3 = runAutomationSweep(run2.nextState);
      const run4 = runAutomationSweep(run3.nextState);

      const assertions = [
        {
          label: 'Run #1 dispatched initial Manager Alerts once',
          passed: run1.managerAlertsSent === 2 && run1.duplicatesPrevented === 0,
          detail: `Sent ${run1.managerAlertsSent} emails`,
        },
        {
          label: 'Runs #2, #3, #4 sent 0 duplicate emails',
          passed:
            run2.managerAlertsSent === 0 &&
            run3.managerAlertsSent === 0 &&
            run4.managerAlertsSent === 0,
          detail: `Runs 2–4 sent ${run2.managerAlertsSent + run3.managerAlertsSent + run4.managerAlertsSent} emails`,
        },
        {
          label: 'Cycle_Key lock intercepted all repeat triggers',
          passed: run4.duplicatesPrevented === 2 && run4.nextState.dispatchedEmails.length === 2,
          detail: `Blocked ${run4.duplicatesPrevented} duplicates in Run #4 · Total outbox = ${run4.nextState.dispatchedEmails.length}`,
        },
      ];
      return {
        report: {
          id,
          passed: assertions.every((a) => a.passed),
          executedAt,
          summary: 'Executed automation 4 consecutive times; Cycle_Key lock prevented every duplicate email and task cycle.',
          assertions,
        },
        resultingState: run4.nextState,
      };
    }
  }
}
