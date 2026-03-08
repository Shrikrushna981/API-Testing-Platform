import { readApiError } from "../utils/apiError";
const BASE_URL = import.meta.env.VITE_API_BASE_URL || "https://docaiuat.icicibankltd.com/api/testing/v1";

export async function createTestCase(payload) {
  const formData = new FormData();
  if (payload.name) {
    formData.append("name", payload.name);
  }
  if (payload.categoryId) {
    formData.append("category_id", String(payload.categoryId));
  }
  if (payload.categoryName) {
    formData.append("category_name", payload.categoryName);
  }
  formData.append("api_endpoint_id", String(payload.apiEndpointId));
  formData.append("validation_rules", JSON.stringify(payload.validationRules));
  formData.append("special_cases", JSON.stringify(payload.specialCases));
  formData.append("request_json", payload.requestFile);
  formData.append("truth_json", payload.truthFile);

  const response = await fetch(`${BASE_URL}/test-cases/`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const errorMessage = await readApiError(response, "Failed to create test case");
    throw new Error(errorMessage);
  }

  return response.json();
}

export async function fetchTestCaseCategories() {
  const response = await fetch(`${BASE_URL}/test-cases/categories`);
  if (!response.ok) {
    const errorMessage = await readApiError(response, "Failed to fetch test case categories");
    throw new Error(errorMessage);
  }
  return response.json();
}

export async function fetchTestCases() {
  const response = await fetch(`${BASE_URL}/test-cases/`);
  if (!response.ok) {
    const errorMessage = await readApiError(response, "Failed to fetch test cases");
    throw new Error(errorMessage);
  }
  return response.json();
}

export async function updateTestCase(testCaseId, payload) {
  const response = await fetch(`${BASE_URL}/test-cases/${testCaseId}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorMessage = await readApiError(response, "Failed to update test case");
    throw new Error(errorMessage);
  }
  return response.json();
}

export async function deleteTestCase(testCaseId) {
  const response = await fetch(`${BASE_URL}/test-cases/${testCaseId}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    const errorMessage = await readApiError(response, "Failed to delete test case");
    throw new Error(errorMessage);
  }
}

export async function executeTestCases(testCaseIds, description) {
  const response = await fetch(`${BASE_URL}/execute`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ test_case_ids: testCaseIds, description }),
  });
  if (!response.ok) {
    const errorMessage = await readApiError(response, "Failed to start execution");
    throw new Error(errorMessage);
  }
  return response.json();
}

export async function createScheduledExecution(payload) {
  const response = await fetch(`${BASE_URL}/schedules`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    const errorMessage = await readApiError(response, "Failed to create schedule");
    throw new Error(errorMessage);
  }

  return response.json();
}
