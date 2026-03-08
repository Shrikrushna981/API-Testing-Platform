import { readApiError } from "../utils/apiError";
const BASE_URL = import.meta.env.VITE_API_BASE_URL || "https://docaiuat.icicibankltd.com/api/testing/v1";

export async function fetchDashboardMetrics() {
  const response = await fetch(`${BASE_URL}/dashboard/metrics`);
  if (!response.ok) {
    throw new Error(await readApiError(response, "Failed to fetch dashboard metrics"));
  }
  return response.json();
}
