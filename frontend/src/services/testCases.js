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

async function startClientExecution(testCaseIds, description) {
  const response = await fetch(`${BASE_URL}/execute/client/start`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ test_case_ids: testCaseIds, description }),
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to start client execution");
  }
  return response.json();
}

async function completeClientExecution(payload) {
  const response = await fetch(`${BASE_URL}/execute/client/complete`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || "Failed to complete client execution");
  }
  return response.json();
}

export async function executeTestCases(testCaseIds, description) {
  const startData = await startClientExecution(testCaseIds, description);
  const testCases = startData.test_cases || [];

  const clientResults = await Promise.all(
    testCases.map(async (testCase) => {
      const startedAt = performance.now();
      try {
        const method = (testCase.method || "POST").toUpperCase();
        const headers = { ...(testCase.headers || {}) };
        const requestInit = {
          method,
          headers,
        };
        if (method !== "GET" && method !== "HEAD") {
          if (!Object.keys(headers).some((key) => key.toLowerCase() === "content-type")) {
            headers["Content-Type"] = "application/json";
          }
          requestInit.body = JSON.stringify(testCase.request_payload || {});
        }

        const response = await fetch(testCase.url, {
          ...requestInit,
        });
        const durationMs = Math.round(performance.now() - startedAt);

        let responsePayload = null;
        try {
          responsePayload = await response.json();
        } catch (_err) {
          responsePayload = null;
        }

        return {
          test_case_id: testCase.test_case_id,
          http_status_code: response.status,
          response_payload: responsePayload,
          error_message: responsePayload ? null : "Response is not valid JSON object",
          duration_ms: durationMs,
        };
      } catch (err) {
        return {
          test_case_id: testCase.test_case_id,
          http_status_code: null,
          response_payload: null,
          error_message: err.message || "Browser request failed",
          duration_ms: Math.round(performance.now() - startedAt),
        };
      }
    })
  );

  return completeClientExecution({
    execution_run_id: startData.execution_run_id,
    results: clientResults,
  });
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
