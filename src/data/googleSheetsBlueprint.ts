import { OpsSystemState } from '../types/ops';
import { formatCycleKey, getCycleThresholds, getTaskStatus } from '../engine/opsEngine';

export const GOOGLE_APPS_SCRIPT_CODE = `/**
 * ALLO INNOWARE — Recurring Operations, Pending Report & Escalation Engine
 * -------------------------------------------------------------------------
 * Bound to Google Sheet with tabs:
 *   1. Employee_Pending_View  (Single-point operating sheet for employees)
 *   2. Task_Master            (Recurring cycle definitions & live state)
 *   3. Completion_Log         (Immutable audit trail of closed cycles)
 *   4. Manager_Monitor        (Consolidated overdue, ack & SLA tracker)
 *   5. SLA_Config             (Cutoffs, escalation hours, recipient emails)
 *
 * Installable Triggers Required:
 *   - onSheetEdit(e)          -> On edit (installable, allows MailApp & LockService)
 *   - onDailyCheckinSubmit(e) -> On form submit (optional 10-sec mobile WhatsApp Form)
 *   - runHourlySlaAutomation  -> Time-driven trigger (Every 30 minutes)
 */

const SHEETS = {
  PENDING: 'Employee_Pending_View',
  MASTER: 'Task_Master',
  LOG: 'Completion_Log',
  MANAGER: 'Manager_Monitor',
  CONFIG: 'SLA_Config',
};

/**
 * 1. SINGLE-POINT COMPLETION HANDLER (Installable onEdit)
 * Employees view pending items and enter Ticket ID / Daily Proof directly
 * in Employee_Pending_View. Checking "Mark Complete" (Col H) closes the
 * cycle, writes Completion_Log, and advances Next_Due_Date in Task_Master.
 */
function onSheetEdit(e) {
  if (!e || !e.range) return;
  const sheet = e.range.getSheet();
  const sheetName = sheet.getName();

  // Route A: Employee completes task in Employee_Pending_View (Col H = checkbox)
  if (sheetName === SHEETS.PENDING && e.range.getColumn() === 8 && e.range.getRow() >= 5) {
    const isChecked = e.value === 'TRUE';
    if (!isChecked) return;

    const row = e.range.getRow();
    const taskId = String(sheet.getRange(row, 1).getValue()).trim();
    const proofInput = String(sheet.getRange(row, 7).getValue()).trim();
    const actorEmail = Session.getActiveUser().getEmail() || String(sheet.getRange(row, 3).getValue());

    if (!taskId) return;
    if (!proofInput) {
      e.range.setValue(false);
      SpreadsheetApp.getUi().alert('Please enter a Ticket ID or WhatsApp confirmation note in Column G before marking complete.');
      return;
    }

    const result = completeCycleAtomic_(taskId, proofInput, actorEmail, 'Sheet Inline');
    if (result.ok) {
      // Clear single-point input fields; formula/refresh updates pending rows
      sheet.getRange(row, 7).clearContent();
      sheet.getRange(row, 8).setValue(false);
      refreshPendingView_();
      refreshManagerMonitor_();
    } else {
      e.range.setValue(false);
      SpreadsheetApp.getUi().alert(result.error);
    }
  }

  // Route B: Manager acknowledges item directly in Manager_Monitor (Col I = Ack Checkbox)
  if (sheetName === SHEETS.MANAGER && e.range.getColumn() === 9 && e.range.getRow() >= 5) {
    if (e.value !== 'TRUE') return;
    const row = e.range.getRow();
    const cycleKey = String(sheet.getRange(row, 2).getValue()).trim();
    const note = String(sheet.getRange(row, 10).getValue()).trim() || 'Reviewed in Manager_Monitor';
    const mgrEmail = Session.getActiveUser().getEmail() || 'ops.manager@alloinnoware.com';
    recordManagerAck_(cycleKey, mgrEmail, note);
  }
}

/**
 * 2. DAILY WHATSAPP CHECK-IN FORM HANDLER (Zero-Friction Daily Proof)
 * Linked Google Form asks only: [Employee Name] + [WhatsApp Update Summary].
 * Submitting closes today's Daily task cycle without opening the spreadsheet.
 */
function onDailyCheckinSubmit(e) {
  if (!e || !e.namedValues) return;
  const employeeName = (e.namedValues['Employee'] || [''])[0].trim();
  const waSnippet = (e.namedValues['WhatsApp Update Confirmation / Summary'] || ['Posted in Ops WhatsApp Group'])[0].trim();
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const master = ss.getSheetByName(SHEETS.MASTER);
  const rows = master.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const taskId = rows[i][0];
    const owner = String(rows[i][2]);
    const freqDays = Number(rows[i][3]);
    if (freqDays === 1 && owner.toLowerCase().includes(employeeName.toLowerCase())) {
      completeCycleAtomic_(taskId, 'WA-FORM: ' + waSnippet, owner, 'Daily Form');
      refreshPendingView_();
      refreshManagerMonitor_();
      break;
    }
  }
}

/**
 * 3. ATOMIC CYCLE CLOSURE + NEXT DUE DATE ENGINE (Idempotent via LockService)
 */
function completeCycleAtomic_(taskId, proofValue, completedBy, channel) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const master = ss.getSheetByName(SHEETS.MASTER);
    const logSheet = ss.getSheetByName(SHEETS.LOG);
    const data = master.getDataRange().getValues();

    let targetRow = -1;
    for (let i = 1; i < data.length; i++) {
      if (String(data[i][0]).trim() === taskId) {
        targetRow = i + 1;
        break;
      }
    }
    if (targetRow === -1) return { ok: false, error: 'Task ID not found in Task_Master.' };

    const rowVals = master.getRange(targetRow, 1, 1, 14).getValues()[0];
    const taskName = rowVals[1];
    const freqDays = Number(rowVals[3]);
    const workingDaysOnly = Boolean(rowVals[4]);
    const currentCycle = Number(rowVals[7]);
    const currentDueDate = new Date(rowVals[8]);
    const cycleKey = taskId + '_C' + String(currentCycle).padStart(2, '0');

    // Prevent duplicate completion logging for the exact same Cycle_Key
    const logData = logSheet.getDataRange().getValues();
    for (let j = 1; j < logData.length; j++) {
      if (String(logData[j][2]) === cycleKey) {
        return { ok: false, error: 'Cycle ' + cycleKey + ' is already recorded as completed.' };
      }
    }

    const now = new Date();
    const cutoff = new Date(currentDueDate);
    cutoff.setHours(18, 0, 0, 0);
    const timeliness = now <= cutoff ? 'On Time' : 'Late';

    const nextDueDate = computeNextDueDate_(currentDueDate, now, freqDays, workingDaysOnly);
    const logId = 'LOG-' + (1000 + logData.length);

    // Append immutable Completion_Log record
    logSheet.appendRow([
      logId,
      taskId,
      cycleKey,
      taskName,
      currentCycle,
      completedBy,
      now,
      currentDueDate,
      proofValue,
      channel,
      timeliness,
      nextDueDate,
    ]);

    // Advance Task_Master in-place and clear cycle alert flags for the new cycle
    master.getRange(targetRow, 8).setValue(currentCycle + 1); // Current_Cycle
    master.getRange(targetRow, 9).setValue(nextDueDate);      // Next_Due_Date
    master.getRange(targetRow, 10).setValue(now);             // Last_Completed_At
    master.getRange(targetRow, 11).setValue(proofValue);      // Last_Proof
    master.getRange(targetRow, 12).setValue('');              // Mgr_Alert_Sent_CycleKey
    master.getRange(targetRow, 13).setValue('');              // Mgr_Ack_Timestamp
    master.getRange(targetRow, 14).setValue('');              // Ldr_Esc_Sent_CycleKey

    return { ok: true, cycleKey: cycleKey, nextDueDate: nextDueDate };
  } finally {
    lock.releaseLock();
  }
}

/**
 * 4. SLA ALERT & LEADERSHIP ESCALATION SWEEP (Idempotent, Zero-Spam)
 * Run every 30 minutes via Time-Driven Trigger.
 */
function runHourlySlaAutomation() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return;

  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const master = ss.getSheetByName(SHEETS.MASTER);
    const cfg = loadSlaConfig_(ss.getSheetByName(SHEETS.CONFIG));
    const webAppUrl = ScriptApp.getService().getUrl() || ss.getUrl();
    const data = master.getDataRange().getValues();
    const now = new Date();

    for (let i = 1; i < data.length; i++) {
      const rowNum = i + 1;
      const taskId = String(data[i][0]).trim();
      if (!taskId) continue;

      const taskName = data[i][1];
      const ownerName = data[i][2];
      const ownerEmail = data[i][5];
      const proofReq = data[i][6];
      const cycleNum = Number(data[i][7]);
      const dueDate = new Date(data[i][8]);
      const cycleKey = taskId + '_C' + String(cycleNum).padStart(2, '0');

      const mgrAlertSentKey = String(data[i][11] || '');
      const mgrAckAt = data[i][12];
      const ldrEscSentKey = String(data[i][13] || '');

      // Threshold 1: Same-day Manager Alert at 18:30 on Due Date
      const mgrThreshold = new Date(dueDate);
      mgrThreshold.setHours(cfg.mgrAlertHour, cfg.mgrAlertMin, 0, 0);

      // Threshold 2: Next Working Day at 11:00 AM Leadership Escalation
      const nextWorkDay = nextWorkingDay_(dueDate);
      const ldrThreshold = new Date(nextWorkDay);
      ldrThreshold.setHours(cfg.ldrEscHour, cfg.ldrEscMin, 0, 0);

      if (now >= mgrThreshold && mgrAlertSentKey !== cycleKey) {
        const ackUrl = webAppUrl + '?action=ack&cycleKey=' + encodeURIComponent(cycleKey);
        MailApp.sendEmail({
          to: cfg.managerEmail,
          cc: ownerEmail,
          subject: '[Action Required · Same-Day SLA] ' + taskName + ' (' + taskId + ') pending for ' + ownerName,
          body:
            'Task: ' + taskName + ' (' + cycleKey + ')\\n' +
            'Owner: ' + ownerName + '\\n' +
            'Due Cutoff: ' + Utilities.formatDate(dueDate, Session.getScriptTimeZone(), 'yyyy-MM-dd') + ' 18:00\\n' +
            'Required Proof: ' + proofReq + '\\n\\n' +
            '1-Click Acknowledge Alert: ' + ackUrl + '\\n' +
            'Escalates automatically to Leadership next working day at 11:00 if unresolved or unacknowledged.',
        });
        master.getRange(rowNum, 12).setValue(cycleKey);
      }

      if (now >= ldrThreshold && ldrEscSentKey !== cycleKey) {
        const reason = !mgrAckAt
          ? 'Task unresolved past 11:00 SLA AND Manager failed to acknowledge by 10:30 AM.'
          : 'Manager acknowledged at ' + mgrAckAt + ', but task remains incomplete past 11:00 AM SLA.';

        MailApp.sendEmail({
          to: cfg.leadershipEmail,
          cc: cfg.managerEmail + ',' + ownerEmail,
          subject: '[LEADERSHIP ESCALATION] ' + taskName + ' (' + taskId + ') unresolved — ' + ownerName,
          body:
            'Tier-2 Leadership Escalation\\n' +
            'Cycle: ' + cycleKey + '\\n' +
            'Assignee: ' + ownerName + '\\n' +
            'Reason: ' + reason + '\\n' +
            'Open Sheet: ' + ss.getUrl(),
        });
        master.getRange(rowNum, 14).setValue(cycleKey);
      }
    }

    refreshPendingView_();
    refreshManagerMonitor_();
  } finally {
    lock.releaseLock();
  }
}

/**
 * 5. ONE-CLICK MANAGER ACKNOWLEDGEMENT WEB APP ENDPOINT
 */
function doGet(e) {
  if (e && e.parameter && e.parameter.action === 'ack' && e.parameter.cycleKey) {
    const cycleKey = e.parameter.cycleKey;
    const mgrEmail = Session.getActiveUser().getEmail() || 'ops.manager@alloinnoware.com';
    recordManagerAck_(cycleKey, mgrEmail, 'Acknowledged via Email Alert Link');
    return HtmlService.createHtmlOutput(
      '<h3>Alert Acknowledged</h3><p>Cycle <b>' + cycleKey + '</b> marked as reviewed by ' + mgrEmail + '.</p>'
    );
  }
  return HtmlService.createHtmlOutput('Allo Innoware Ops Automation Endpoint Active.');
}

function recordManagerAck_(cycleKey, mgrEmail, note) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const master = ss.getSheetByName(SHEETS.MASTER);
  const data = master.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    const rowKey = String(data[i][0]).trim() + '_C' + String(data[i][7]).padStart(2, '0');
    if (rowKey === cycleKey) {
      master.getRange(i + 1, 13).setValue(new Date());
      break;
    }
  }
  refreshManagerMonitor_();
}

function computeNextDueDate_(currentDue, completedAt, freqDays, workingDaysOnly) {
  const anchor = completedAt > currentDue ? new Date(completedAt) : new Date(currentDue);
  if (freqDays === 1 && workingDaysOnly) {
    return nextWorkingDay_(anchor);
  }
  const next = new Date(anchor);
  next.setDate(next.getDate() + freqDays);
  if (workingDaysOnly) {
    while (next.getDay() === 0 || next.getDay() === 6) next.setDate(next.getDate() + 1);
  }
  return next;
}

function nextWorkingDay_(dateObj) {
  const d = new Date(dateObj);
  d.setDate(d.getDate() + 1);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d;
}

function loadSlaConfig_(cfgSheet) {
  return {
    mgrAlertHour: Number(cfgSheet.getRange('B2').getValue() || 18),
    mgrAlertMin: Number(cfgSheet.getRange('B3').getValue() || 30),
    ldrEscHour: Number(cfgSheet.getRange('B4').getValue() || 11),
    ldrEscMin: Number(cfgSheet.getRange('B5').getValue() || 0),
    managerEmail: String(cfgSheet.getRange('B6').getValue() || 'ops.manager@alloinnoware.com'),
    leadershipEmail: String(cfgSheet.getRange('B7').getValue() || 'hr.ops.allo@gmail.com'),
  };
}
`;

export interface SheetTabBlueprint {
  tabName: string;
  purpose: string;
  columns: { col: string; header: string; formulaOrRule: string }[];
}

export const SHEET_BLUEPRINT_TABS: SheetTabBlueprint[] = [
  {
    tabName: 'Employee_Pending_View',
    purpose: 'Single-point operating workspace. Employees filter by their name in B2, see only active due/overdue tasks, type Ticket ID or Daily WhatsApp note in Col G, and check Col H to close the cycle.',
    columns: [
      { col: 'A', header: 'Task_ID', formulaOrRule: '=FILTER(Task_Master!A2:A, (Task_Master!I2:I<=TODAY()+1) * IF($B$2="All", TRUE, Task_Master!C2:C=$B$2))' },
      { col: 'B', header: 'Task_Name', formulaOrRule: 'Populated dynamically via FILTER from Task_Master' },
      { col: 'C', header: 'Assigned_To', formulaOrRule: 'Owner mapped from Task_Master' },
      { col: 'D', header: 'Due_Date_Cycle', formulaOrRule: 'TEXT(Next_Due_Date,"yyyy-mm-dd") & " · Cycle #" & Current_Cycle' },
      { col: 'E', header: 'Live_Status', formulaOrRule: '=IFS(L2=A2&"_C"&TEXT(H2,"00"),"Escalated", TODAY()>I2,"Overdue", TODAY()=I2,"Due Today", TRUE,"Upcoming")' },
      { col: 'F', header: 'Proof_Required', formulaOrRule: 'Ticket ID or WhatsApp Check-in confirmation' },
      { col: 'G', header: 'Completion_Proof_Input', formulaOrRule: 'Editable cell: Employee enters Ticket ID (e.g. PORTAL-4821) or Daily WA note' },
      { col: 'H', header: 'Mark_Complete', formulaOrRule: 'Data Validation Checkbox -> Triggers onSheetEdit(e) atomic cycle closure' },
    ],
  },
  {
    tabName: 'Task_Master',
    purpose: 'Authoritative configuration and live state for every recurring operational task. Stores cycle number, next due date, and idempotent alert lock keys.',
    columns: [
      { col: 'A', header: 'Task_ID', formulaOrRule: 'Unique key (TSK-001, TSK-002...)' },
      { col: 'B', header: 'Task_Name', formulaOrRule: 'Descriptive recurring task title' },
      { col: 'C', header: 'Assigned_To', formulaOrRule: 'Employee A / B / C / D' },
      { col: 'D', header: 'Frequency_Days', formulaOrRule: '1 (Daily), 7, 15, or 30' },
      { col: 'E', header: 'Working_Days_Only', formulaOrRule: 'TRUE for Daily (skips Sat/Sun via WORKDAY)' },
      { col: 'F', header: 'Owner_Email', formulaOrRule: 'Used for CC on SLA notifications' },
      { col: 'G', header: 'Proof_Requirement', formulaOrRule: 'Ticket ID vs WhatsApp Check-in' },
      { col: 'H', header: 'Current_Cycle', formulaOrRule: 'Auto-incremented by Apps Script on closure' },
      { col: 'I', header: 'Next_Due_Date', formulaOrRule: '=IF(E2, WORKDAY(MAX(J2,I2),1), MAX(J2,I2)+D2) on cycle completion' },
      { col: 'J', header: 'Last_Completed_At', formulaOrRule: 'Timestamp stamped by Apps Script' },
      { col: 'K', header: 'Last_Proof', formulaOrRule: 'Last Ticket ID or WhatsApp summary' },
      { col: 'L', header: 'Mgr_Alert_Sent_CycleKey', formulaOrRule: 'Deduplication key e.g. TSK-002_C04 (prevents duplicate same-day emails)' },
      { col: 'M', header: 'Mgr_Ack_Timestamp', formulaOrRule: 'Stamped via Manager_Monitor checkbox or 1-click Web App link' },
      { col: 'N', header: 'Ldr_Esc_Sent_CycleKey', formulaOrRule: 'Deduplication key for Tier-2 Leadership Escalation' },
    ],
  },
  {
    tabName: 'Completion_Log',
    purpose: 'Append-only immutable audit log capturing every completed task cycle, proof reference, timeliness, and newly assigned cycle due date.',
    columns: [
      { col: 'A', header: 'Log_ID', formulaOrRule: 'LOG-1001, LOG-1002...' },
      { col: 'B', header: 'Task_ID', formulaOrRule: 'Foreign key to Task_Master' },
      { col: 'C', header: 'Cycle_Key', formulaOrRule: 'Unique composite key (TSK-002_C04) enforced against duplicates' },
      { col: 'D', header: 'Task_Name', formulaOrRule: 'Task name snapshot' },
      { col: 'E', header: 'Cycle_Number', formulaOrRule: 'Completed cycle integer' },
      { col: 'F', header: 'Completed_By', formulaOrRule: 'Authenticated sheet user / Form submitter' },
      { col: 'G', header: 'Completed_At', formulaOrRule: 'Server timestamp' },
      { col: 'H', header: 'Cycle_Due_Date', formulaOrRule: 'Target due date for that cycle' },
      { col: 'I', header: 'Proof_Ticket_or_Update', formulaOrRule: 'Ticket ID or WhatsApp confirmation text' },
      { col: 'J', header: 'Submission_Channel', formulaOrRule: 'Sheet Inline / Daily Form' },
      { col: 'K', header: 'Timeliness', formulaOrRule: 'On Time vs Late against 18:00 cutoff' },
      { col: 'L', header: 'Next_Due_Assigned', formulaOrRule: 'Calculated due date for Cycle N+1' },
    ],
  },
  {
    tabName: 'Manager_Monitor',
    purpose: 'Consolidated cross-team exception board. Managers see all Due Today, Overdue, Alerted, and Escalated tasks without checking employees individually.',
    columns: [
      { col: 'A-H', header: 'Filtered Exception View', formulaOrRule: '=QUERY(Task_Master!A:N, "select A,B,C,H,I,L,M,N where I <= date \'"&TEXT(TODAY(),"yyyy-mm-dd")&"\'")' },
      { col: 'I', header: 'Manager_Ack_Checkbox', formulaOrRule: 'Tick to acknowledge review directly in sheet' },
      { col: 'J', header: 'Manager_Action_Note', formulaOrRule: 'Follow-up note logged for leadership audit' },
    ],
  },
  {
    tabName: 'SLA_Config',
    purpose: 'Centralized SLA timing parameters referenced by Apps Script so ops leaders can tune cutoffs without editing code.',
    columns: [
      { col: 'A', header: 'Parameter', formulaOrRule: 'Cutoff_Hour, Mgr_Alert_Hour, Mgr_Ack_Deadline, Ldr_Esc_Hour, Emails' },
      { col: 'B', header: 'Value', formulaOrRule: '18:00 cutoff -> 18:30 Same-Day Alert -> 10:30 AM Ack -> 11:00 AM Escalation' },
    ],
  },
];

export function generateTaskMasterCsv(state: OpsSystemState): string {
  const headers = [
    'Task_ID',
    'Task_Name',
    'Assigned_To',
    'Frequency_Days',
    'Working_Days_Only',
    'Owner_Email',
    'Proof_Requirement',
    'Current_Cycle',
    'Next_Due_Date',
    'Last_Completed_At',
    'Last_Proof',
    'Live_Status',
    'Mgr_Alert_Sent_CycleKey',
    'Mgr_Ack_Timestamp',
    'Ldr_Esc_Sent_CycleKey',
  ];

  const rows = state.tasks.map((t) => {
    const cycleKey = formatCycleKey(t.id, t.currentCycle);
    const alert = state.cycleAlerts[cycleKey];
    const status = getTaskStatus(t, state.simulatedNow, state.slaConfig, alert);
    return [
      t.id,
      t.name,
      t.ownerName,
      String(t.frequencyDays),
      t.workingDaysOnly ? 'TRUE' : 'FALSE',
      t.ownerEmail,
      t.proofRequirementLabel,
      String(t.currentCycle),
      t.dueDate,
      t.lastCompletedAt || '',
      t.lastProof || '',
      status,
      alert?.managerAlertSentAt ? cycleKey : '',
      alert?.managerAcknowledgedAt || '',
      alert?.leadershipEscalatedAt ? cycleKey : '',
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',');
  });

  return [headers.join(','), ...rows].join('\n');
}

export function generateCompletionLogCsv(state: OpsSystemState): string {
  const headers = [
    'Log_ID',
    'Task_ID',
    'Cycle_Key',
    'Task_Name',
    'Cycle_Number',
    'Completed_By',
    'Completed_At',
    'Due_Date',
    'Proof_Value',
    'Channel',
    'Timeliness',
    'Next_Due_Date_Assigned',
  ];

  const rows = state.completionLogs.map((l) =>
    [
      l.logId,
      l.taskId,
      l.cycleKey,
      l.taskName,
      String(l.cycleNumber),
      l.completedBy,
      l.completedAt,
      l.dueDate,
      l.proofValue,
      l.proofChannel,
      l.timeliness,
      l.nextDueDateAssigned,
    ]
      .map((cell) => `"${String(cell).replace(/"/g, '""')}"`)
      .join(',')
  );

  return [headers.join(','), ...rows].join('\n');
}

export function getSlaTimelineSummary(state: OpsSystemState) {
  const sampleThresholds = getCycleThresholds(state.simulatedNow.split('T')[0], state.slaConfig);
  return {
    cutoff: state.slaConfig.cutoffTime,
    managerAlert: state.slaConfig.managerAlertTime,
    managerAckDeadline: state.slaConfig.managerAckDeadlineTime,
    leadershipEscalation: state.slaConfig.leadershipEscalationTime,
    sampleThresholds,
  };
}
