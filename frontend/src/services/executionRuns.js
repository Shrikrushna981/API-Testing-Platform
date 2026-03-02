const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/testing/v1";

export async function fetchExecutionRuns(limit = 50) {
  const response = await fetch(`${BASE_URL}/execution-runs?limit=${limit}`);
  if (!response.ok) {
    throw new Error("Failed to fetch execution runs");
  }
  return response.json();
}

export function getExecutionReportDownloadUrl(executionRunId) {
  return `${BASE_URL}/execution-runs/${executionRunId}/report`;
}
