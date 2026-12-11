import { useState } from 'react';
import { Check, Copy, Download, FileCode2, TableProperties } from 'lucide-react';
import {
  generateCompletionLogCsv,
  generateTaskMasterCsv,
  GOOGLE_APPS_SCRIPT_CODE,
  SHEET_BLUEPRINT_TABS,
} from '../data/googleSheetsBlueprint';
import { OpsSystemState } from '../types/ops';

interface GoogleSheetsPackageViewProps {
  state: OpsSystemState;
}

function downloadFile(filename: string, content: string, mime = 'text/plain;charset=utf-8;') {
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

export function GoogleSheetsPackageView({ state }: GoogleSheetsPackageViewProps) {
  const [copiedCode, setCopiedCode] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GOOGLE_APPS_SCRIPT_CODE);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      {/* Overview + Exports */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-lg p-5">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Google Sheets Architecture & Apps Script Package
          </h2>
          <p className="text-sm text-slate-600">
            Complete production-ready Google Sheet schema, dynamic formulas, SLA escalation design rationale, and installable Google Apps Script (<span className="font-mono text-xs">Code.gs</span>) ready to deploy.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => downloadFile('Code.gs', GOOGLE_APPS_SCRIPT_CODE)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download Code.gs</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile('Task_Master.csv', generateTaskMasterCsv(state), 'text/csv;charset=utf-8;')
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Task_Master.csv</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                'Completion_Log.csv',
                generateCompletionLogCsv(state),
                'text/csv;charset=utf-8;'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Completion_Log.csv</span>
          </button>
        </div>
      </div>

      {/* Design Proposals: Daily Task Method & SLA Timing Logic (Test 3 & Test 7) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            Daily Task Completion Method (Zero-Friction WhatsApp Proof)
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            Because daily operational updates happen in WhatsApp rather than a ticketing portal, asking employees for a Ticket ID creates friction. Our system supports two low-effort completion paths that write to the exact same master cycle:
          </p>
          <ul className="space-y-2 text-xs text-slate-700">
            <li>
              <span className="font-semibold text-slate-900">1. Sheet Inline 1-Click Check-in:</span> In{' '}
              <span className="font-mono">Employee_Pending_View</span>, the daily row offers a pre-filled WhatsApp confirmation dropdown/note + single checkbox, closing the cycle in 2 seconds.
            </li>
            <li>
              <span className="font-semibold text-slate-900">2. Mobile 10-Second Google Form:</span> Linked via{' '}
              <span className="font-mono">onDailyCheckinSubmit(e)</span>. Employees tap a phone home-screen bookmark right after sending their WhatsApp message, select their name, paste/confirm their note, and submit without opening a spreadsheet on mobile.
            </li>
            <li>
              <span className="font-semibold text-slate-900">3. Working-Day Rollover:</span>{' '}
              <span className="font-mono">WORKDAY(anchor, 1)</span> skips Saturday and Sunday automatically so Friday check-ins schedule Monday due dates.
            </li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">
            SLA Timing & Escalation Architecture (Test 7 Reasoning)
          </h3>
          <div className="space-y-2 text-xs text-slate-700 leading-relaxed">
            <div className="flex items-start justify-between gap-4 py-1.5 border-b border-slate-100">
              <span className="font-mono font-medium text-slate-900 whitespace-nowrap">
                18:00 · EOD Cutoff
              </span>
              <span className="text-slate-600 text-right">
                Standard end-of-day completion target for Daily & Periodic tasks.
              </span>
            </div>
            <div className="flex items-start justify-between gap-4 py-1.5 border-b border-slate-100">
              <span className="font-mono font-medium text-amber-800 whitespace-nowrap">
                18:30 · Same-Day Alert
              </span>
              <span className="text-slate-600 text-right">
                30-min grace buffer prevents false-alarm emails for employees wrapping up at 6:05 PM; sends 1 digest email to Manager with 1-click Ack URL.
              </span>
            </div>
            <div className="flex items-start justify-between gap-4 py-1.5 border-b border-slate-100">
              <span className="font-mono font-medium text-slate-900 whitespace-nowrap">
                Next Day 10:30 · Ack Window
              </span>
              <span className="text-slate-600 text-right">
                Gives Manager morning standup window to review & follow up without midnight escalation noise.
              </span>
            </div>
            <div className="flex items-start justify-between gap-4 py-1.5">
              <span className="font-mono font-medium text-red-700 whitespace-nowrap">
                Next Day 11:00 · Leadership
              </span>
              <span className="text-slate-600 text-right">
                Fires if still incomplete OR Manager failed to acknowledge by 10:30 AM. Locked by <span className="font-mono">Cycle_Key</span> so it fires strictly once per cycle.
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* 5-Tab Google Sheet Schema Reference */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2">
          <TableProperties className="w-4 h-4 text-emerald-700" />
          <h3 className="text-sm font-semibold text-slate-900">
            5-Tab Google Sheet Structure & Formulas
          </h3>
        </div>

        <div className="space-y-5">
          {SHEET_BLUEPRINT_TABS.map((tab) => (
            <div key={tab.tabName} className="border border-slate-200 rounded-md overflow-hidden">
              <div className="bg-slate-50 px-4 py-2.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                <span className="font-mono text-xs font-semibold text-slate-900">
                  {tab.tabName}
                </span>
                <span className="text-xs text-slate-600">{tab.purpose}</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 px-4 w-16">Col</th>
                      <th className="py-2 px-4 w-56">Header</th>
                      <th className="py-2 px-4">Formula / Automation Rule</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {tab.columns.map((c) => (
                      <tr key={c.col + c.header}>
                        <td className="py-2 px-4 font-mono text-slate-500">{c.col}</td>
                        <td className="py-2 px-4 font-mono font-medium text-slate-900">
                          {c.header}
                        </td>
                        <td className="py-2 px-4 font-mono text-slate-700">{c.formulaOrRule}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Complete Code.gs Viewer */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-slate-100">
          <div className="flex items-center gap-2 text-xs font-mono">
            <FileCode2 className="w-4 h-4 text-emerald-400" />
            <span>Code.gs — Production Google Apps Script</span>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded border border-slate-700 cursor-pointer"
          >
            {copiedCode ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Code.gs</span>
              </>
            )}
          </button>
        </div>
        <pre className="p-4 text-xs font-mono text-slate-800 bg-slate-50 overflow-x-auto max-h-[480px] leading-relaxed">
          {GOOGLE_APPS_SCRIPT_CODE}
        </pre>
      </div>
    </div>
  );
}
