import { Link } from "react-router-dom";
import { useEffect, useState } from "react";

import { fetchDashboardMetrics } from "../services/dashboard";

const defaultMetrics = {
  total_apis: 0,
  total_test_cases: 0,
  overall_success_rate: 0,
  total_runs: 0,
  recent_activity: [],
  scheduled_runs: [],
};

function MetricCard({ title, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <p className="text-sm font-medium text-slate-600">{title}</p>
      <p className="mt-2 text-3xl font-bold text-slate-900">{value}</p>
    </div>
  );
}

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

function DashboardPage() {
  const [metrics, setMetrics] = useState(defaultMetrics);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadMetrics() {
      setLoading(true);
      setError("");
      try {
        const data = await fetchDashboardMetrics();
        setMetrics(data);
      } catch (err) {
        setError(err.message || "Failed to load dashboard metrics");
      } finally {
        setLoading(false);
      }
    }

    loadMetrics();
  }, []);

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">Platform execution overview and key quality metrics.</p>
        </div>

        <div className="flex gap-2">
          <Link
            to="/api-endpoints"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Add API
          </Link>
          <Link
            to="/test-cases"
            className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Add Test Case
          </Link>
        </div>
      </div>

      {loading && <p className="text-sm text-slate-500">Loading metrics...</p>}
      {error && <p className="mb-4 text-sm text-red-600">{error}</p>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="Total APIs" value={metrics.total_apis} />
        <MetricCard title="Total Test Cases" value={metrics.total_test_cases} />
        <MetricCard title="Success Rate" value={`${metrics.overall_success_rate}%`} />
        <MetricCard title="Total Runs" value={metrics.total_runs} />
      </div>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-lg font-semibold text-slate-900">Recent Activity</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Run</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Test Case</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Status</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Duration</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics.recent_activity.length === 0 && (
                <tr>
                  <td className="px-4 py-6 text-sm text-slate-500" colSpan={5}>
                    No recent test execution records.
                  </td>
                </tr>
              )}

              {metrics.recent_activity.map((item, index) => (
                <tr key={`${item.execution_run_id}-${item.test_case_name}-${index}`} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm text-slate-700">{item.execution_run_id}</td>
                  <td className="px-4 py-3 text-sm text-slate-800">{item.test_case_name}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{item.status}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{item.duration_ms ?? "-"} ms</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{formatDate(item.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-4 py-3">
          <h2 className="text-lg font-semibold text-slate-900">Scheduled Runs</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Type</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Mode</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Description</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Tests</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Next Run</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Last Executed</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Last Run ID</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics.scheduled_runs.length === 0 && (
                <tr>
                  <td className="px-4 py-6 text-sm text-slate-500" colSpan={9}>
                    No scheduled executions configured.
                  </td>
                </tr>
              )}

              {metrics.scheduled_runs.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm text-slate-700">{item.id}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">
                    {item.schedule_type === "DAILY"
                      ? "Everyday"
                      : item.schedule_type === "EVERY_N_DAYS"
                        ? `Every ${item.interval_days} day(s)`
                        : "Once"}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-700">{item.execution_mode}</td>
                  <td className="px-4 py-3 text-sm text-slate-800">{item.description}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{item.test_case_count}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{formatDate(item.next_run_at)}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{formatDate(item.last_executed_at)}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{item.last_execution_run_id ?? "-"}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{item.is_active ? "Active" : "Completed"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default DashboardPage;
