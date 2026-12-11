import { CheckCircle2, Mail, ShieldAlert } from 'lucide-react';
import { formatReadableDateTime } from '../engine/opsEngine';
import { OpsSystemState } from '../types/ops';

interface AlertOutboxViewProps {
  state: OpsSystemState;
  onAcknowledgeFromEmail: (taskId: string, cycleNumber: number) => void;
  onRunSweep: () => void;
}

export function AlertOutboxView({
  state,
  onAcknowledgeFromEmail,
  onRunSweep,
}: AlertOutboxViewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-lg p-5">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Email Alert & Leadership Escalation Outbox
          </h2>
          <p className="text-sm text-slate-600">
            Live record of automated MailApp emails dispatched by the SLA sweep engine. Each email carries a unique <span className="font-mono text-xs text-slate-800">dedupeKey</span> guaranteeing zero duplicate emails even if the trigger executes multiple times.
          </p>
        </div>

        <button
          type="button"
          onClick={onRunSweep}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <Mail className="w-3.5 h-3.5" />
          <span>Trigger Automation Sweep Now</span>
        </button>
      </div>

      {state.dispatchedEmails.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-12 text-center space-y-2">
          <Mail className="w-8 h-8 text-slate-300 mx-auto" />
          <div className="text-sm font-medium text-slate-900">
            No alert or escalation emails dispatched yet
          </div>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            At the current simulated clock ({formatReadableDateTime(state.simulatedNow)}), no tasks have crossed the {state.slaConfig.managerAlertTime} same-day manager alert threshold. Advance the clock in the top bar or run Tests 4–8 to inspect live email dispatches.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {state.dispatchedEmails.map((email) => {
            const task = state.tasks.find((t) => t.id === email.taskId);
            const cycleNum = Number(email.cycleKey.split('_C')[1] || 1);
            const alertState = state.cycleAlerts[email.cycleKey];
            const isLeadership = email.tier === 'LEADERSHIP_ESCALATION';

            return (
              <div
                key={email.id}
                className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {isLeadership ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-red-700">
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Tier 2 · Leadership Escalation</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                          <Mail className="w-3.5 h-3.5" />
                          <span>Tier 1 · Same-Day Manager Alert</span>
                        </span>
                      )}
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {formatReadableDateTime(email.sentAt)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="font-mono text-slate-500">
                        Lock Key: {email.dedupeKey}
                      </span>
                    </div>

                    <h3 className="text-sm font-semibold text-slate-900">{email.subject}</h3>

                    <div className="text-xs text-slate-600">
                      <span>To: </span>
                      <span className="font-mono text-slate-800">{email.to}</span>
                      {email.cc && (
                        <>
                          <span className="mx-2 text-slate-300">|</span>
                          <span>CC: </span>
                          <span className="font-mono text-slate-700">{email.cc}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {!isLeadership && (
                    <div className="shrink-0">
                      {alertState?.managerAcknowledgedAt ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            Acked at {formatReadableDateTime(alertState.managerAcknowledgedAt)}
                          </span>
                        </span>
                      ) : task && task.currentCycle === cycleNum ? (
                        <button
                          type="button"
                          onClick={() => onAcknowledgeFromEmail(email.taskId, cycleNum)}
                          className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md cursor-pointer whitespace-nowrap"
                        >
                          Simulate 1-Click Email Ack Link
                        </button>
                      ) : (
                        <span className="text-xs text-slate-500">Cycle already closed</span>
                      )}
                    </div>
                  )}
                </div>

                <pre className="bg-slate-50 border border-slate-200 rounded-md p-3.5 text-xs font-mono text-slate-700 whitespace-pre-wrap leading-relaxed overflow-x-auto">
                  {email.body}
                </pre>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
