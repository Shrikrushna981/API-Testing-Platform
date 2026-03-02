import { createLogger } from "../utils/logger";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/testing/v1";
const logger = createLogger("service.api-endpoints");

export async function fetchAPIEndpoints() {
  logger.info("Fetching API endpoints");
  const response = await fetch(`${BASE_URL}/api-endpoints/`);
  if (!response.ok) {
    logger.error("Failed to fetch API endpoints", { status: response.status });
    throw new Error("Failed to fetch API endpoints");
  }
  logger.info("Fetched API endpoints successfully");
  return response.json();
}

export async function createAPIEndpoint(payload) {
  logger.info("Creating API endpoint", { name: payload?.name, method: payload?.method });
  const response = await fetch(`${BASE_URL}/api-endpoints/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    logger.error("Failed to create API endpoint", { status: response.status });
    throw new Error("Failed to create API endpoint");
  }

  logger.info("API endpoint created successfully");
  return response.json();
}

