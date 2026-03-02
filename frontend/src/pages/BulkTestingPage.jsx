import { useEffect, useState } from "react";

import JsonTreeSelector from "../components/JsonTreeSelector";
import { fetchBulkReports, runBulkTest } from "../services/bulkTesting";
import { createLogger } from "../utils/logger";

const logger = createLogger("page.bulk-testing");

function formatJson(text) {
  if (!text.trim()) {
    return text;
  }
  return JSON.stringify(JSON.parse(text), null, 2);
}

function formatDate(value) {
  if (!value) {
    return "-";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

function BulkTestingPage() {
  const [apiUrl, setApiUrl] = useState("");
  const [method, setMethod] = useState("POST");
  const [headersText, setHeadersText] = useState("{\n  \"Content-Type\": \"application/json\"\n}");
  const [sampleRequestText, setSampleRequestText] = useState("{}");
  const [sampleRequestJson, setSampleRequestJson] = useState({});
  const [documentBase64FieldPath, setDocumentBase64FieldPath] = useState("");
  const [sourceType, setSourceType] = useState("local");
  const [sourcePath, setSourcePath] = useState("");
  const [sampleResponseText, setSampleResponseText] = useState("{}");
  const [sampleResponseJson, setSampleResponseJson] = useState({});
  const [selectedFields, setSelectedFields] = useState([]);

  const [reports, setReports] = useState([]);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [running, setRunning] = useState(false);
  const [requestPickerMessage, setRequestPickerMessage] = useState("");

  async function loadReports() {
    try {
      const data = await fetchBulkReports();
      setReports(data.reports || []);
      logger.info("Bulk reports loaded", { count: data.reports?.length ?? 0 });
    } catch (err) {
      logger.error("Failed loading bulk reports", err);
      setError(err.message || "Failed to load reports");
    }
  }

  useEffect(() => {
    loadReports();
  }, []);

  function onFormatHeaders() {
    try {
      setHeadersText(formatJson(headersText));
      setError("");
    } catch (_err) {
      setError("Headers must be valid JSON object");
    }
  }

  function onFormatSampleRequest() {
    try {
      const formatted = formatJson(sampleRequestText);
      setSampleRequestText(formatted);
      setSampleRequestJson(JSON.parse(formatted || "{}"));
      setError("");
    } catch (_err) {
      setError("Sample request body must be valid JSON");
    }
  }

  function onLoadRequestTree() {
    try {
      const parsed = sampleRequestText.trim() ? JSON.parse(sampleRequestText) : {};
      setSampleRequestJson(parsed);
      setRequestPickerMessage("Request JSON loaded. Click 'Use Path' next to the target base64 field.");
      setError("");
    } catch (_err) {
      setError("Sample request body must be valid JSON to use request field picker");
    }
  }

  function onPickRequestPath(path) {
    setDocumentBase64FieldPath(path);
    setRequestPickerMessage(`Selected base64 field path: ${path}`);
  }

  function onFormatSampleResponse() {
    try {
      const formatted = formatJson(sampleResponseText);
      setSampleResponseText(formatted);
      setSampleResponseJson(JSON.parse(formatted || "{}"));
      setError("");
    } catch (_err) {
      setError("Sample response must be valid JSON");
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!apiUrl.trim() || !documentBase64FieldPath.trim() || !sourcePath.trim()) {
      setError("Please fill all required fields");
      return;
    }

    let parsedHeaders = {};
    let parsedSampleRequest = {};
    let parsedSampleResponse = {};

    try {
      parsedHeaders = headersText.trim() ? JSON.parse(headersText) : {};
      parsedSampleRequest = sampleRequestText.trim() ? JSON.parse(sampleRequestText) : {};
      parsedSampleResponse = sampleResponseText.trim() ? JSON.parse(sampleResponseText) : {};
    } catch (_err) {
      setError("Headers, sample request, and sample response must be valid JSON");
      return;
    }

    setRunning(true);
    logger.info("Bulk test submission started", { apiUrl: apiUrl.trim(), sourceType, sourcePath: sourcePath.trim() });
    try {
      const result = await runBulkTest({
        api_url: apiUrl.trim(),
        method,
        headers: parsedHeaders,
        sample_request_body: parsedSampleRequest,
        document_base64_field_path: documentBase64FieldPath.trim(),
        source_type: sourceType,
        source_path: sourcePath.trim(),
        sample_response: parsedSampleResponse,
        selected_response_fields: selectedFields,
      });

      setSuccess(
        `Bulk test completed. Documents: ${result.total_documents}, Success: ${result.success_count}, Failed: ${result.failed_count}`
      );
      logger.info("Bulk test submission completed", result);

      await loadReports();
    } catch (err) {
      logger.error("Bulk test submission failed", err);
      setError(err.message || "Bulk test execution failed");
    } finally {
      setRunning(false);
    }
  }

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Bulk Testing</h1>
        <p className="mt-1 text-sm text-slate-600">
          Execute one API across multiple local/GCS documents and export selected response fields to Excel.
        </p>
      </div>

      <form onSubmit={onSubmit} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">API URL</label>
            <input
              type="url"
              value={apiUrl}
              onChange={(event) => setApiUrl(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="https://api.example.com/extract"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Method</label>
            <select
              value={method}
              onChange={(event) => setMethod(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="POST">POST</option>
              <option value="PUT">PUT</option>
              <option value="PATCH">PATCH</option>
            </select>
          </div>
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-sm font-medium text-slate-700">Headers (JSON)</label>
            <button
              type="button"
              onClick={onFormatHeaders}
              className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
            >
              Format
            </button>
          </div>
          <textarea
            rows={6}
            value={headersText}
            onChange={(event) => setHeadersText(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-sm font-medium text-slate-700">Sample Request Body (JSON)</label>
            <button
              type="button"
              onClick={onFormatSampleRequest}
              className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
            >
              Format
            </button>
          </div>
          <textarea
            rows={8}
            value={sampleRequestText}
            onChange={(event) => {
              const nextText = event.target.value;
              setSampleRequestText(nextText);
              try {
                const parsed = nextText.trim() ? JSON.parse(nextText) : {};
                setSampleRequestJson(parsed);
              } catch (_err) {
                // keep last valid tree state until JSON is fixed
              }
            }}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={onLoadRequestTree}
              className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
            >
              Load Request Field Picker
            </button>
            {requestPickerMessage && <span className="text-xs text-emerald-700">{requestPickerMessage}</span>}
          </div>
          <div className="mt-3">
            <JsonTreeSelector
              jsonData={sampleRequestJson}
              selectedKeys={documentBase64FieldPath ? [documentBase64FieldPath] : []}
              onChange={() => {}}
              onPathSelect={onPickRequestPath}
              pathPickerTargetLabel="Document Base64 Field Path"
            />
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label className="mb-1 block text-sm font-medium text-slate-700">Document Base64 Field Path</label>
            <input
              type="text"
              value={documentBase64FieldPath}
              onChange={(event) => setDocumentBase64FieldPath(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="request.document.base64_content"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Source Type</label>
            <select
              value={sourceType}
              onChange={(event) => setSourceType(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="local">Local Folder</option>
              <option value="gcs">GCS Bucket</option>
            </select>
          </div>
        </div>

        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700">
            {sourceType === "local" ? "Local Folder Path" : "GCS Path (gs://bucket/prefix)"}
          </label>
          <input
            type="text"
            value={sourcePath}
            onChange={(event) => setSourcePath(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            placeholder={sourceType === "local" ? "C:\\docs\\input" : "gs://my-bucket/folder"}
            required
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-sm font-medium text-slate-700">Sample Response (JSON)</label>
            <button
              type="button"
              onClick={onFormatSampleResponse}
              className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700"
            >
              Format
            </button>
          </div>
          <textarea
            rows={8}
            value={sampleResponseText}
            onChange={(event) => setSampleResponseText(event.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
          />
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">Select Response Fields for Excel Columns</h2>
            <span className="text-xs text-slate-600">Selected: {selectedFields.length}</span>
          </div>
          <JsonTreeSelector jsonData={sampleResponseJson} selectedKeys={selectedFields} onChange={setSelectedFields} />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {success && <p className="text-sm text-emerald-700">{success}</p>}

        <button
          type="submit"
          disabled={running}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {running ? "Running..." : "Run Bulk Test"}
        </button>
      </form>

      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold text-slate-900">Generated Reports</h2>
        <div className="overflow-hidden rounded-lg border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">File</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Created</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Size</th>
                <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Download</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.length === 0 && (
                <tr>
                  <td className="px-4 py-6 text-sm text-slate-500" colSpan={4}>
                    No reports found.
                  </td>
                </tr>
              )}
              {reports.map((report) => (
                <tr key={report.file_name} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm text-slate-800">{report.file_name}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{formatDate(report.created_at)}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{report.size_bytes}</td>
                  <td className="px-4 py-3 text-sm">
                    <a
                      href={report.download_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex rounded bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      Download
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}

export default BulkTestingPage;
