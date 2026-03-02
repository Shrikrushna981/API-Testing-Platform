const BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000/api/testing/v1";

export async function createTestCase(payload) {
  const formData = new FormData();
  formData.append("name", payload.name);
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

export async function fetchTestCases() {
  const response = await fetch(`${BASE_URL}/test-cases/`);
  if (!response.ok) {
    throw new Error("Failed to fetch test cases");
  }
  return response.json();
}
