import { useMemo, useState } from "react";
import { createLogger } from "../utils/logger";
import { toUserErrorMessage } from "../utils/apiError";

const logger = createLogger("page.postman-tool");

function formatJson(text) {
  if (!text.trim()) {
    return text;
  }

  const parsed = JSON.parse(text);
  return JSON.stringify(parsed, null, 2);
}

function safeParseJson(text) {
  if (!text.trim()) {
    return null;
  }
  return JSON.parse(text);
}

function tryFormatResponseBody(text) {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch (_error) {
    return text;
  }
}

function createFormDataRow() {
  return {
    id: crypto.randomUUID(),
    key: "",
    type: "text",
    textValue: "",
    fileValue: null,
  };
}

function PostmanToolPage() {
  const [method, setMethod] = useState("GET");
  const [url, setUrl] = useState("");
  const [headersText, setHeadersText] = useState("{\n  \"Content-Type\": \"application/json\"\n}");
  const [bodyType, setBodyType] = useState("raw");
  const [bodyText, setBodyText] = useState("{}");
  const [formDataRows, setFormDataRows] = useState([createFormDataRow()]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const [responseStatus, setResponseStatus] = useState("");
  const [responseTimeMs, setResponseTimeMs] = useState(null);
  const [responseHeaders, setResponseHeaders] = useState("{}");
  const [responseBody, setResponseBody] = useState("");

  const methods = useMemo(() => ["GET", "POST", "PUT", "PATCH", "DELETE"], []);
  const hasBody = ["POST", "PUT", "PATCH", "DELETE"].includes(method);

  function formatHeaders() {
    try {
      setHeadersText(formatJson(headersText));
      setError("");
    } catch (_error) {
      setError("Headers must be valid JSON object");
    }
  }

  function formatBody() {
    try {
      setBodyText(formatJson(bodyText));
      setError("");
    } catch (_error) {
      setError("Body must be valid JSON");
    }
  }

  function addFormDataRow() {
    setFormDataRows((prev) => [...prev, createFormDataRow()]);
  }

  function removeFormDataRow(id) {
    setFormDataRows((prev) => {
      const next = prev.filter((row) => row.id !== id);
      return next.length > 0 ? next : [createFormDataRow()];
    });
  }

  function updateFormDataRow(id, patch) {
    setFormDataRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  }

  async function onSend(event) {
    event.preventDefault();
    setError("");

    if (!url.trim()) {
      setError("URL is required");
      return;
    }

    let parsedHeaders = {};
    let parsedBody = null;
    let formDataBody = null;

    try {
      parsedHeaders = safeParseJson(headersText) || {};
      if (typeof parsedHeaders !== "object" || Array.isArray(parsedHeaders)) {
        throw new Error("Headers must be a JSON object");
      }
    } catch (_error) {
      setError("Headers must be valid JSON object");
      return;
    }

    if (hasBody && bodyType === "raw" && bodyText.trim()) {
      try {
        parsedBody = safeParseJson(bodyText);
      } catch (_error) {
        setError("Body must be valid JSON");
        return;
      }
    }

    if (hasBody && bodyType === "form-data") {
      formDataBody = new FormData();
      for (const row of formDataRows) {
        const key = row.key.trim();
        if (!key) {
          continue;
        }

        if (row.type === "text") {
          formDataBody.append(key, row.textValue ?? "");
        } else if (row.type === "file" && row.fileValue) {
          formDataBody.append(key, row.fileValue);
        } else if (row.type === "file") {
          setError(`Please select a file for key "${key}"`);
          return;
        }
      }
    }

    setSending(true);
    const startTime = performance.now();
    logger.info("Sending request", { method, url: url.trim(), bodyType });

    try {
      const response = await fetch(url.trim(), {
        method,
        headers: parsedHeaders,
        body: !hasBody
          ? null
          : bodyType === "form-data"
            ? formDataBody
            : parsedBody === null
              ? null
              : JSON.stringify(parsedBody),
      });

      const endTime = performance.now();
      setResponseTimeMs(Math.round(endTime - startTime));
      setResponseStatus(`${response.status} ${response.statusText}`);

      const responseHeaderObj = {};
      response.headers.forEach((value, key) => {
        responseHeaderObj[key] = value;
      });
      setResponseHeaders(JSON.stringify(responseHeaderObj, null, 2));

      const rawText = await response.text();
      setResponseBody(tryFormatResponseBody(rawText));
      logger.info("Request completed", { status: response.status, durationMs: Math.round(endTime - startTime) });
    } catch (err) {
      logger.error("Request failed", err);
      setError(toUserErrorMessage(err, "Failed to call API"));
      setResponseStatus("");
      setResponseTimeMs(null);
      setResponseHeaders("{}");
      setResponseBody("");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Postman Tool</h1>
        <p className="mt-1 text-sm text-slate-600">Simple API client for ad-hoc request and response inspection.</p>
      </div>

      <form onSubmit={onSend} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 md:flex-row">
          <select
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm md:w-40"
          >
            {methods.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <input
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="https://api.example.com/resource"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            required
          />
          <button
            type="submit"
            disabled={sending}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm font-semibold text-slate-800">Headers (JSON)</label>
              <button
                type="button"
                onClick={formatHeaders}
                className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
              >
                Format
              </button>
            </div>
            <textarea
              value={headersText}
              onChange={(event) => setHeadersText(event.target.value)}
              rows={10}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <label className="text-sm font-semibold text-slate-800">Body</label>
              <div className="flex items-center gap-2">
                <select
                  value={bodyType}
                  onChange={(event) => setBodyType(event.target.value)}
                  className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
                  disabled={!hasBody}
                >
                  <option value="raw">raw JSON</option>
                  <option value="form-data">form-data</option>
                </select>
                {bodyType === "raw" && (
                  <button
                    type="button"
                    onClick={formatBody}
                    className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
                    disabled={!hasBody}
                  >
                    Format
                  </button>
                )}
              </div>
            </div>

            {bodyType === "raw" ? (
              <textarea
                value={bodyText}
                onChange={(event) => setBodyText(event.target.value)}
                rows={10}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
                disabled={!hasBody}
              />
            ) : (
              <div className="space-y-2 rounded-lg border border-slate-300 p-2">
                {formDataRows.map((row) => (
                  <div key={row.id} className="grid gap-2 md:grid-cols-12">
                    <input
                      type="text"
                      value={row.key}
                      onChange={(event) => updateFormDataRow(row.id, { key: event.target.value })}
                      placeholder="key"
                      className="rounded border border-slate-300 px-2 py-1 text-xs md:col-span-4"
                      disabled={!hasBody}
                    />
                    <select
                      value={row.type}
                      onChange={(event) =>
                        updateFormDataRow(row.id, {
                          type: event.target.value,
                          textValue: "",
                          fileValue: null,
                        })
                      }
                      className="rounded border border-slate-300 px-2 py-1 text-xs md:col-span-2"
                      disabled={!hasBody}
                    >
                      <option value="text">text</option>
                      <option value="file">file</option>
                    </select>
                    {row.type === "text" ? (
                      <input
                        type="text"
                        value={row.textValue}
                        onChange={(event) => updateFormDataRow(row.id, { textValue: event.target.value })}
                        placeholder="value"
                        className="rounded border border-slate-300 px-2 py-1 text-xs md:col-span-5"
                        disabled={!hasBody}
                      />
                    ) : (
                      <input
                        type="file"
                        onChange={(event) =>
                          updateFormDataRow(row.id, {
                            fileValue: event.target.files?.[0] || null,
                          })
                        }
                        className="rounded border border-slate-300 px-2 py-1 text-xs md:col-span-5"
                        disabled={!hasBody}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => removeFormDataRow(row.id)}
                      className="rounded border border-rose-300 px-2 py-1 text-xs font-semibold text-rose-700 md:col-span-1"
                      disabled={!hasBody}
                    >
                      X
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={addFormDataRow}
                  className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
                  disabled={!hasBody}
                >
                  + Add Row
                </button>
              </div>
            )}
          </div>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap gap-4 text-sm">
          <p>
            <span className="font-semibold text-slate-700">Status:</span> {responseStatus || "-"}
          </p>
          <p>
            <span className="font-semibold text-slate-700">Time:</span> {responseTimeMs !== null ? `${responseTimeMs} ms` : "-"}
          </p>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold text-slate-800">Response Headers</h2>
          <pre className="max-h-56 overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{responseHeaders}</pre>
        </div>

        <div>
          <h2 className="mb-2 text-sm font-semibold text-slate-800">Response Body</h2>
          <pre className="max-h-[28rem] overflow-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">{responseBody || ""}</pre>
        </div>
      </div>
    </section>
  );
}

export default PostmanToolPage;
