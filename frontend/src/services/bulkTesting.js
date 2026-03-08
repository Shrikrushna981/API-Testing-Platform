import { createLogger } from "../utils/logger";
import { readApiError } from "../utils/apiError";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "https://docaiuat.icicibankltd.com/api/testing/v1";
const logger = createLogger("service.bulk-testing");

export async function runBulkTest(payload) {
  logger.info("Running bulk test", {
    sourceType: payload?.source_type,
    selectedFields: payload?.selected_response_fields?.length ?? 0,
  });
  const response = await fetch(`${BASE_URL}/bulk-tests/run`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorMessage = await readApiError(response, "Failed to run bulk test");
    logger.error("Bulk test run failed", { status: response.status, detail: errorMessage });
    throw new Error(errorMessage);
  }

  logger.info("Bulk test run completed");
  return response.json();
}

export async function fetchBulkReports() {
  logger.info("Fetching bulk reports");
  const response = await fetch(`${BASE_URL}/bulk-tests/reports`);
  if (!response.ok) {
    logger.error("Failed to fetch bulk reports", { status: response.status });
    throw new Error(await readApiError(response, "Failed to fetch bulk reports"));
  }
  logger.info("Fetched bulk reports successfully");
  return response.json();
}
