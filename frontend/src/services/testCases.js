const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/testing/v1";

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
    const errorText = await response.text();
    throw new Error(errorText || "Failed to create test case");
  }

  return response.json();
}

export async function fetchTestCaseCategories() {
  const response = await fetch(`${BASE_URL}/test-cases/categories`);
  if (!response.ok) {
    throw new Error("Failed to fetch test case categories");
  }
  return response.json();
}

export async function fetchTestCases() {
  const response = await fetch(`${BASE_URL}/test-cases/`);
  if (!response.ok) {
    throw new Error("Failed to fetch test cases");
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
    const errorText = await response.text();
    throw new Error(errorText || "Failed to update test case");
  }
  return response.json();
}

export async function deleteTestCase(testCaseId) {
  const response = await fetch(`${BASE_URL}/test-cases/${testCaseId}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to delete test case");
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
    const errorText = await response.text();
    throw new Error(errorText || "Failed to start execution");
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
    const errorText = await response.text();
    throw new Error(errorText || "Failed to create schedule");
  }

  return response.json();
}
