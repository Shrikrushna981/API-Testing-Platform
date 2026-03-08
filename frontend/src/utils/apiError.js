function normalizeDetail(detail) {
  if (!detail) {
    return "";
  }

  if (typeof detail === "string") {
    return detail;
  }

  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        if (typeof item === "string") {
          return item;
        }
        if (item && typeof item === "object") {
          const location = Array.isArray(item.loc) ? item.loc.join(".") : "";
          const message = item.msg || JSON.stringify(item);
          return location ? `${location}: ${message}` : message;
        }
        return String(item);
      })
      .join("; ");
  }

  if (typeof detail === "object") {
    return JSON.stringify(detail);
  }

  return String(detail);
}

function mapKnownError(detailMessage, fallbackMessage) {
  const message = (detailMessage || "").toLowerCase();

  if (message.includes("request_json must be a json file")) {
    return "Request file must be a .json file. .txt and other file types are not accepted.";
  }
  if (message.includes("truth_json must be a json file")) {
    return "Truth/response file must be a .json file. .txt and other file types are not accepted.";
  }
  if (message.includes("invalid json provided for validation_rules")) {
    return "Validation rules payload is invalid. Please reselect validation keys and try again.";
  }
  if (message.includes("invalid json provided for special_cases")) {
    return "Special cases JSON is invalid. Fix JSON format and try again.";
  }
  if (message.includes("validation_rules must be a list of strings")) {
    return "Validation rules must contain only JSON paths as text values.";
  }
  if (message.includes("special_cases must be an object")) {
    return "Special cases must be a JSON object.";
  }
  if (message.includes("either category_id or category_name is required")) {
    return "Select an existing category or provide a new category name.";
  }
  if (message.includes("test case category not found")) {
    return "Selected test case category does not exist anymore. Refresh and try again.";
  }
  if (message.includes("api endpoint not found")) {
    return "Selected API endpoint was not found. Refresh and choose a valid endpoint.";
  }
  if (message.includes("test case not found")) {
    return "Selected test case no longer exists. Refresh the page.";
  }
  if (message.includes("test case cannot be deleted")) {
    return "Test case cannot be deleted because execution history exists.";
  }
  if (message.includes("invalid or inactive test case ids")) {
    return "One or more selected test cases are inactive or invalid. Refresh and select active test cases.";
  }
  if (message.includes("interval_days is required")) {
    return "For 'Execute every N days', please provide interval days.";
  }
  if (message.includes("run_date is required")) {
    return "For one-time schedule, please select a fixed date.";
  }
  if (message.includes("schedule time is in the past")) {
    return "Schedule date/time is in the past. Choose a future date/time.";
  }
  if (message.includes("failed to enqueue execution")) {
    return "Execution could not be queued. RabbitMQ may be unavailable. Please retry.";
  }
  if (message.includes("invalid json")) {
    return "Invalid JSON provided. Please fix JSON format and try again.";
  }
  if (message.includes("field required")) {
    return "Some required fields are missing. Please fill all mandatory fields and retry.";
  }
  if (message.includes("value error")) {
    return "Provided value is invalid. Please review the form inputs.";
  }
  if (message.includes("internal server error")) {
    return "Server error occurred. Please try again.";
  }

  return detailMessage || fallbackMessage;
}

export function toUserErrorMessage(error, fallbackMessage = "Something went wrong. Please try again.") {
  if (!error) {
    return fallbackMessage;
  }

  const raw = typeof error === "string" ? error : error.message || "";
  const normalized = String(raw || "").trim();

  if (!normalized) {
    return fallbackMessage;
  }

  const lower = normalized.toLowerCase();
  if (lower.includes("failed to fetch") || lower.includes("networkerror")) {
    return "Network error. Please check connection and backend availability.";
  }
  if (lower.includes("unexpected token") || lower.includes("json")) {
    return "Invalid JSON format. Please review the input and try again.";
  }
  if (lower.includes("typeerror") || lower.includes("referenceerror") || lower.includes("syntaxerror")) {
    return "Unexpected input error. Please review inputs and retry.";
  }

  return mapKnownError(normalized, fallbackMessage);
}

export async function readApiError(response, fallbackMessage) {
  let rawText = "";
  try {
    rawText = await response.text();
  } catch (_err) {
    rawText = "";
  }

  if (!rawText) {
    if (response.status >= 500) {
      return "Server error occurred. Please try again.";
    }
    return fallbackMessage;
  }

  try {
    const parsed = JSON.parse(rawText);
    const detailText = normalizeDetail(parsed?.detail);
    return mapKnownError(detailText, fallbackMessage);
  } catch (_err) {
    return mapKnownError(rawText, fallbackMessage);
  }
}
