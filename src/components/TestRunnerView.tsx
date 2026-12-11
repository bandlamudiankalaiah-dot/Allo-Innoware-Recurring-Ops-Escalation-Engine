import { useState } from 'react';
import { ArrowRight, CheckCircle2, Play, RotateCcw, XCircle } from 'lucide-react';
import { executeTestCase, TEST_CASES_META } from '../engine/testRunner';
import { OpsSystemState, TestCaseId, TestExecutionReport } from '../types/ops';

interface TestRunnerViewProps {
  onApplyTestState: (state: OpsSystemState, label: string) => void;
}

export function TestRunnerView({ onApplyTestState }: TestRunnerViewProps) {
  const [reports, setReports] = useState<Partial<Record<TestCaseId, TestExecutionReport>>>({});
  const [cachedStates, setCachedStates] = useState<Partial<Record<TestCaseId, OpsSystemState>>>({});

  const runSingle = (id: TestCaseId) => {
    const { report, resultingState } = executeTestCase(id);
    setReports((prev) => ({ ...prev, [id]: report }));
    setCachedStates((prev) => ({ ...prev, [id]: resultingState }));
  };

  const runAll = () => {
    const nextReports: Partial<Record<TestCaseId, TestExecutionReport>> = {};
    const nextStates: Partial<Record<TestCaseId, OpsSystemState>> = {};
    for (const meta of TEST_CASES_META) {
      const { report, resultingState } = executeTestCase(meta.id);
      nextReports[meta.id] = report;
      nextStates[meta.id] = resultingState;
    }
    setReports(nextReports);
    setCachedStates(nextStates);
  };

  const completedCount = Object.keys(reports).length;
  const passedCount = Object.values(reports).filter((r) => r?.passed).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-white border border-slate-200 rounded-lg p-5">
        <div className="space-y-1 max-w-2xl">
          <h2 className="text-lg font-semibold text-slate-900 tracking-tight">
            Verification Suite — Assignment Test Cases (Tests 1–8)
          </h2>
          <p className="text-sm text-slate-600">
            Execute each assignment requirement against the live recurring task & SLA engine. Click "Load into Live Sheet" on any test to inspect its resulting Task_Master, Completion_Log, and Dispatched Emails across the app.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {completedCount > 0 && (
            <span className="text-xs font-mono tabular-nums text-slate-700">
              {passedCount}/{completedCount} Verified
            </span>
          )}
          {completedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setReports({});
                setCachedStates({});
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          )}
          <button
            type="button"
            onClick={runAll}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run All 8 Tests</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {TEST_CASES_META.map((meta) => {
          const report = reports[meta.id];
          const resultingState = cachedStates[meta.id];

          return (
            <div
              key={meta.id}
              className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
                    <span>{meta.number}</span>
                    {report && (
                      <>
                        <span aria-hidden="true">·</span>
                        {report.passed ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold font-sans">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Passed</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-700 font-semibold font-sans">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>Failed</span>
                          </span>
                        )}
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => runSingle(meta.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" />
                    <span>{report ? 'Re-run' : 'Run Test'}</span>
                  </button>
                </div>

                <h3 className="text-sm font-semibold text-slate-900">{meta.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{meta.objective}</p>

                {!report ? (
                  <div className="text-xs text-slate-500 pt-1 border-t border-slate-100">
                    Expected: {meta.expectedOutcome}
                  </div>
                ) : (
                  <div className="space-y-2 pt-2 border-t border-slate-200">
                    <div className="text-xs font-medium text-slate-800">{report.summary}</div>
                    <ul className="space-y-1.5">
                      {report.assertions.map((assertion, idx) => (
                        <li key={idx} className="text-xs flex items-start gap-2">
                          {assertion.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-red-700 shrink-0 mt-0.5" />
                          )}
                          <div>
                            <div className="text-slate-800 font-medium">{assertion.label}</div>
                            <div className="text-slate-500 font-mono text-[11px]">
                              {assertion.detail}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {report && resultingState && (
                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    type="button"
                    onClick={() => onApplyTestState(resultingState, `${meta.number}: ${meta.title}`)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 hover:text-emerald-900 cursor-pointer"
                  >
                    <span>Load Resulting State into Live Sheet</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
