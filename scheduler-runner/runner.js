import { chromium } from "playwright";

const API_BASE_URL = "https://docaiuat.icicibankltd.com/api/testing/v1";
const RUNNER_TOKEN = process.env.SCHEDULE_RUNNER_TOKEN || "";
const REQUEST_TIMEOUT_MS = Number(process.env.REQUEST_TIMEOUT_MS || "60000");

function authHeaders() {
  const headers = { "Content-Type": "application/json" };
  if (RUNNER_TOKEN) {
    headers["x-schedule-runner-token"] = RUNNER_TOKEN;
  }
  return headers;
}

async function jsonRequest(path, init = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      signal: controller.signal,
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} ${path} ${text || ""}`.trim());
    }
    return data;
  } finally {
    clearTimeout(timeout);
  }
}

async function executeCasesInBrowser(testCases) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("about:blank");

  const results = [];
  for (const testCase of testCases) {
    const result = await page.evaluate(async (tc) => {
      const started = performance.now();
      try {
        const method = (tc.method || "POST").toUpperCase();
        const headers = { ...(tc.headers || {}) };
        const requestInit = { method, headers };
        if (method !== "GET" && method !== "HEAD") {
          if (!Object.keys(headers).some((key) => key.toLowerCase() === "content-type")) {
            headers["Content-Type"] = "application/json";
          }
          requestInit.body = JSON.stringify(tc.request_payload || {});
        }

        const response = await fetch(tc.url, requestInit);
        let responsePayload = null;
        try {
          responsePayload = await response.json();
        } catch (_err) {
          responsePayload = null;
        }
        return {
          test_case_id: tc.test_case_id,
          http_status_code: response.status,
          response_payload: responsePayload,
          error_message: responsePayload ? null : "Response is not valid JSON object",
          duration_ms: Math.round(performance.now() - started),
        };
      } catch (err) {
        return {
          test_case_id: tc.test_case_id,
          http_status_code: null,
          response_payload: null,
          error_message: err?.message || "Browser request failed",
          duration_ms: Math.round(performance.now() - started),
        };
      }
    }, testCase);

    results.push(result);
  }

  await context.close();
  await browser.close();
  return results;
}

async function runSchedule(schedule) {
  const startPayload = {
    test_case_ids: schedule.test_case_ids || [],
    description: schedule.description || `Scheduled run ${schedule.id}`,
    scheduled_execution_id: schedule.id,
  };

  const startData = await jsonRequest("/execute/client/start", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify(startPayload),
  });

  const testCases = startData?.test_cases || [];
  if (testCases.length === 0) {
    throw new Error(`No executable test cases for schedule ${schedule.id}`);
  }

  const results = await executeCasesInBrowser(testCases);
  const completed = await jsonRequest("/execute/client/complete", {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      execution_run_id: startData.execution_run_id,
      results,
    }),
  });

  await jsonRequest(`/schedules/browser/${schedule.id}/finalize`, {
    method: "POST",
    headers: authHeaders(),
    body: JSON.stringify({
      success: true,
      execution_run_id: completed.execution_run_id,
    }),
  });
}

async function main() {
  const schedules = await jsonRequest("/schedules/browser/claim-due?limit=20", {
    method: "POST",
    headers: authHeaders(),
  });

  if (!Array.isArray(schedules) || schedules.length === 0) {
    console.log("No due browser schedules.");
    return;
  }

  for (const schedule of schedules) {
    try {
      console.log(`Running schedule ${schedule.id}`);
      await runSchedule(schedule);
      console.log(`Completed schedule ${schedule.id}`);
    } catch (err) {
      console.error(`Schedule ${schedule.id} failed`, err);
      try {
        await jsonRequest(`/schedules/browser/${schedule.id}/finalize`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({ success: false }),
        });
      } catch (finalizeErr) {
        console.error(`Failed to finalize schedule ${schedule.id}`, finalizeErr);
      }
    }
  }
}

main().catch((err) => {
  console.error("Runner failed", err);
  process.exit(1);
});
