const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/testing/v1";

export async function fetchDashboardMetrics() {
  const response = await fetch(`${BASE_URL}/dashboard/metrics`);
  if (!response.ok) {
    throw new Error("Failed to fetch dashboard metrics");
  }
  return response.json();
}
