import { readApiError } from "../utils/apiError";
const BASE_URL = import.meta.env.VITE_API_BASE_URL || "https://docaiuat.icicibankltd.com/api/testing/v1";

export async function fetchExecutionRuns(limit = 50) {
  const response = await fetch(`${BASE_URL}/execution-runs?limit=${limit}`);
  if (!response.ok) {
    throw new Error(await readApiError(response, "Failed to fetch execution runs"));
  }
  return response.json();
}

export function getExecutionReportDownloadUrl(executionRunId) {
  return `${BASE_URL}/execution-runs/${executionRunId}/report`;
}
