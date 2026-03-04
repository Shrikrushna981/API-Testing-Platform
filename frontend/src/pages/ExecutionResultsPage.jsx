import { useEffect, useState } from "react";

import { fetchExecutionRuns, getExecutionReportDownloadUrl } from "../services/executionRuns";

function formatDate(value) {
  if (!value) {
    return "-";
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString();
}

function ExecutionResultsPage() {
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadRuns() {
      setLoading(true);
      setError("");
      try {
        const data = await fetchExecutionRuns();
        setRuns(data.runs || []);
      } catch (err) {
        setError(err.message || "Failed to load execution history");
      } finally {
        setLoading(false);
      }
    }

    loadRuns();
  }, []);

  return (
    <section>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Execution Results</h1>
        <p className="mt-1 text-sm text-slate-600">Run history with on-demand Excel report export.</p>
      </div>

      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Run ID</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Description</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Status</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Total</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Passed</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Failed</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Started</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Completed</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Report</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && (
              <tr>
                <td className="px-4 py-6 text-sm text-slate-500" colSpan={9}>
                  Loading execution history...
                </td>
              </tr>
            )}

            {!loading && runs.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-sm text-slate-500" colSpan={9}>
                  No execution runs found.
                </td>
              </tr>
            )}

            {!loading &&
              runs.map((run) => (
                <tr key={run.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm text-slate-800">{run.id}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{run.description || "-"}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{run.status}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{run.total_tests}</td>
                  <td className="px-4 py-3 text-sm text-emerald-700">{run.passed_tests}</td>
                  <td className="px-4 py-3 text-sm text-rose-700">{run.failed_tests}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{formatDate(run.started_at)}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{formatDate(run.completed_at)}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">
                    {run.status === "COMPLETED" ? (
                      <a
                        className="inline-flex rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                        href={getExecutionReportDownloadUrl(run.id)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Download Report
                      </a>
                    ) : (
                      "-"
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export default ExecutionResultsPage;
