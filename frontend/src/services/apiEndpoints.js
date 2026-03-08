import { createLogger } from "../utils/logger";
import { readApiError } from "../utils/apiError";

const BASE_URL = import.meta.env.VITE_API_BASE_URL || "https://docaiuat.icicibankltd.com/api/testing/v1";
const logger = createLogger("service.api-endpoints");

export async function fetchAPIEndpoints() {
  logger.info("Fetching API endpoints");
  const response = await fetch(`${BASE_URL}/api-endpoints/`);
  if (!response.ok) {
    logger.error("Failed to fetch API endpoints", { status: response.status });
    throw new Error(await readApiError(response, "Failed to fetch API endpoints"));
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
    throw new Error(await readApiError(response, "Failed to create API endpoint"));
  }

  logger.info("API endpoint created successfully");
  return response.json();
}

export async function updateAPIEndpoint(endpointId, payload) {
  logger.info("Updating API endpoint", { endpointId });
  const response = await fetch(`${BASE_URL}/api-endpoints/${endpointId}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    logger.error("Failed to update API endpoint", { status: response.status, endpointId });
    throw new Error(await readApiError(response, "Failed to update API endpoint"));
  }

  logger.info("API endpoint updated successfully", { endpointId });
  return response.json();
}

export async function deleteAPIEndpoint(endpointId) {
  logger.info("Deleting API endpoint", { endpointId });
  const response = await fetch(`${BASE_URL}/api-endpoints/${endpointId}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    logger.error("Failed to delete API endpoint", { status: response.status, endpointId });
    throw new Error(await readApiError(response, "Failed to delete API endpoint"));
  }

  logger.info("API endpoint deleted successfully", { endpointId });
}

