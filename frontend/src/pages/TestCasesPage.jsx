import { useEffect, useMemo, useState } from "react";

import JsonTreeSelector from "../components/JsonTreeSelector";
import { fetchAPIEndpoints } from "../services/apiEndpoints";
import { createTestCase } from "../services/testCases";

const initialSpecialCases = {
  aadhaar_masking: {
    enabled: false,
    base64_fields_text: "",
    aadhaar_number_fields_text: "",
  },
  watermarking: {
    enabled: false,
    base64_fields_text: "",
    watermark_text: "",
    threshold: "0.8",
  },
};

const pathPickerTargets = [
  { value: "aadhaar_base64", label: "Aadhaar Masking - Base64 Fields" },
  { value: "aadhaar_number", label: "Aadhaar Masking - Aadhaar Number Fields" },
  { value: "watermark_base64", label: "Watermarking - Base64 Fields" },
];

function parsePathList(rawText) {
  return rawText
    .split(/[\n,]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function appendUniquePath(rawText, path) {
  const existing = parsePathList(rawText);
  if (existing.includes(path)) {
    return rawText;
  }
  return [...existing, path].join("\n");
}

function buildSpecialCasesPayload(specialCases) {
  return {
    aadhaar_masking: {
      enabled: specialCases.aadhaar_masking.enabled,
      base64_fields: parsePathList(specialCases.aadhaar_masking.base64_fields_text),
      aadhaar_number_fields: parsePathList(specialCases.aadhaar_masking.aadhaar_number_fields_text),
    },
    watermarking: {
      enabled: specialCases.watermarking.enabled,
      base64_fields: parsePathList(specialCases.watermarking.base64_fields_text),
      watermark_text: specialCases.watermarking.watermark_text.trim(),
      threshold: Number(specialCases.watermarking.threshold || 0.8),
    },
  };
}

function TestCasesPage() {
  const [apiOptions, setApiOptions] = useState([]);
  const [loadingApis, setLoadingApis] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [name, setName] = useState("");
  const [apiEndpointId, setApiEndpointId] = useState("");
  const [requestFile, setRequestFile] = useState(null);
  const [truthFile, setTruthFile] = useState(null);
  const [truthJsonData, setTruthJsonData] = useState(null);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [specialCases, setSpecialCases] = useState(initialSpecialCases);
  const [pathPickerTarget, setPathPickerTarget] = useState("");
  const [pathPickerMessage, setPathPickerMessage] = useState("");

  const selectedCount = useMemo(() => selectedKeys.length, [selectedKeys]);
  const activePathTargetLabel = useMemo(
    () => pathPickerTargets.find((item) => item.value === pathPickerTarget)?.label || "",
    [pathPickerTarget]
  );

  useEffect(() => {
    async function loadApis() {
      setLoadingApis(true);
      try {
        const data = await fetchAPIEndpoints();
        setApiOptions(data);
      } catch (err) {
        setError(err.message || "Failed to load APIs");
      } finally {
        setLoadingApis(false);
      }
    }

    loadApis();
  }, []);

  async function onTruthFileChange(event) {
    const file = event.target.files?.[0] || null;
    setTruthFile(file);
    setTruthJsonData(null);
    setSelectedKeys([]);

    if (!file) {
      return;
    }

    try {
      const fileText = await file.text();
      const parsed = JSON.parse(fileText);
      setTruthJsonData(parsed);
    } catch (_err) {
      setError("Truth JSON is not a valid JSON file");
    }
  }

  function updateAadhaarField(field, value) {
    setSpecialCases((prev) => ({
      ...prev,
      aadhaar_masking: {
        ...prev.aadhaar_masking,
        [field]: value,
      },
    }));
  }

  function updateWatermarkField(field, value) {
    setSpecialCases((prev) => ({
      ...prev,
      watermarking: {
        ...prev.watermarking,
        [field]: value,
      },
    }));
  }

  function resetForm() {
    setName("");
    setApiEndpointId("");
    setRequestFile(null);
    setTruthFile(null);
    setTruthJsonData(null);
    setSelectedKeys([]);
    setSpecialCases(initialSpecialCases);
    setPathPickerTarget("");
    setPathPickerMessage("");
  }

  function onPathPick(path) {
    if (!pathPickerTarget) {
      return;
    }

    if (pathPickerTarget === "aadhaar_base64") {
      const next = appendUniquePath(specialCases.aadhaar_masking.base64_fields_text, path);
      updateAadhaarField("base64_fields_text", next);
      setPathPickerMessage(`Added to Aadhaar base64 fields: ${path}`);
      return;
    }

    if (pathPickerTarget === "aadhaar_number") {
      const next = appendUniquePath(specialCases.aadhaar_masking.aadhaar_number_fields_text, path);
      updateAadhaarField("aadhaar_number_fields_text", next);
      setPathPickerMessage(`Added to Aadhaar number fields: ${path}`);
      return;
    }

    if (pathPickerTarget === "watermark_base64") {
      const next = appendUniquePath(specialCases.watermarking.base64_fields_text, path);
      updateWatermarkField("base64_fields_text", next);
      setPathPickerMessage(`Added to Watermark base64 fields: ${path}`);
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!apiEndpointId || !requestFile || !truthFile || !name.trim()) {
      setError("Please complete all required fields");
      return;
    }

    const specialCasesPayload = buildSpecialCasesPayload(specialCases);

    setSubmitting(true);
    try {
      const response = await createTestCase({
        name: name.trim(),
        apiEndpointId: Number(apiEndpointId),
        requestFile,
        truthFile,
        validationRules: selectedKeys,
        specialCases: specialCasesPayload,
      });

      setSuccess(`Test case created (ID: ${response.test_case.id})`);
      resetForm();
    } catch (err) {
      setError(err.message || "Failed to create test case");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">New Test Case</h1>
        <p className="mt-1 text-sm text-slate-600">
          Upload request/truth JSON, pick nested validation keys, and configure special-case rules.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6">
        <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
          <div>
            <label htmlFor="name" className="mb-1 block text-sm font-medium text-slate-700">
              Test Case Name
            </label>
            <input
              id="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              placeholder="Passport OCR - Baseline"
              required
            />
          </div>

          <div>
            <label htmlFor="apiEndpointId" className="mb-1 block text-sm font-medium text-slate-700">
              Select API Endpoint
            </label>
            <select
              id="apiEndpointId"
              value={apiEndpointId}
              onChange={(event) => setApiEndpointId(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
              disabled={loadingApis}
              required
            >
              <option value="">{loadingApis ? "Loading APIs..." : "Choose API"}</option>
              {apiOptions.map((api) => (
                <option key={api.id} value={api.id}>
                  {api.name} ({api.method})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="requestJson" className="mb-1 block text-sm font-medium text-slate-700">
              Request JSON
            </label>
            <input
              id="requestJson"
              type="file"
              accept="application/json,.json"
              onChange={(event) => setRequestFile(event.target.files?.[0] || null)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label htmlFor="truthJson" className="mb-1 block text-sm font-medium text-slate-700">
              Truth JSON
            </label>
            <input
              id="truthJson"
              type="file"
              accept="application/json,.json"
              onChange={onTruthFileChange}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-900">Validation Key Selection</h2>
            <span className="text-sm text-slate-600">Selected: {selectedCount}</span>
          </div>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            {pathPickerTargets.map((target) => (
              <button
                key={target.value}
                type="button"
                onClick={() => setPathPickerTarget(target.value)}
                className={`rounded border px-2 py-1 text-xs font-semibold ${
                  pathPickerTarget === target.value
                    ? "border-brand-600 bg-brand-50 text-brand-700"
                    : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                Pick for {target.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPathPickerTarget("")}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Disable Path Picker
            </button>
          </div>
          {pathPickerMessage && <p className="mb-2 text-xs text-emerald-700">{pathPickerMessage}</p>}
          <JsonTreeSelector
            jsonData={truthJsonData}
            selectedKeys={selectedKeys}
            onChange={setSelectedKeys}
            onPathSelect={pathPickerTarget ? onPathPick : undefined}
            pathPickerTargetLabel={activePathTargetLabel}
          />
          {selectedKeys.length > 0 && (
            <p className="mt-3 text-xs text-slate-600">{selectedKeys.join(", ")}</p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-5">
          <h2 className="text-lg font-semibold text-slate-900">Special Cases</h2>

          <div className="rounded-lg border border-slate-200 p-4">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={specialCases.aadhaar_masking.enabled}
                onChange={() => updateAadhaarField("enabled", !specialCases.aadhaar_masking.enabled)}
              />
              Aadhaar Masking
            </label>
            <p className="mt-1 text-xs text-slate-600">
              Provide response dot-paths for masked image base64 fields and Aadhaar number fields (comma or newline separated).
            </p>
            <div className="mt-3 grid gap-3 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Masked Base64 Field Paths</label>
                <textarea
                  rows={3}
                  value={specialCases.aadhaar_masking.base64_fields_text}
                  onChange={(event) => updateAadhaarField("base64_fields_text", event.target.value)}
                  placeholder="document.masked_front_base64"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Aadhaar Number Field Paths</label>
                <textarea
                  rows={3}
                  value={specialCases.aadhaar_masking.aadhaar_number_fields_text}
                  onChange={(event) => updateAadhaarField("aadhaar_number_fields_text", event.target.value)}
                  placeholder="document.aadhaar_number"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 p-4">
            <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
              <input
                type="checkbox"
                checked={specialCases.watermarking.enabled}
                onChange={() => updateWatermarkField("enabled", !specialCases.watermarking.enabled)}
              />
              Watermarking
            </label>
            <p className="mt-1 text-xs text-slate-600">
              Provide watermarked base64 response field path(s) and watermark text. OCR raw text must match watermark at ~80%.
            </p>
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <div className="md:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-700">Watermarked Base64 Field Paths</label>
                <textarea
                  rows={3}
                  value={specialCases.watermarking.base64_fields_text}
                  onChange={(event) => updateWatermarkField("base64_fields_text", event.target.value)}
                  placeholder="document.watermarked_base64"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">Similarity Threshold</label>
                <input
                  type="number"
                  min="0"
                  max="1"
                  step="0.05"
                  value={specialCases.watermarking.threshold}
                  onChange={(event) => updateWatermarkField("threshold", event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-slate-700">Watermark Text</label>
              <input
                type="text"
                value={specialCases.watermarking.watermark_text}
                onChange={(event) => updateWatermarkField("watermark_text", event.target.value)}
                placeholder="CONFIDENTIAL"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={submitting}
            className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
          >
            {submitting ? "Saving..." : "Create Test Case"}
          </button>
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {success && <p className="text-sm text-emerald-700">{success}</p>}
      </form>
    </section>
  );
}

export default TestCasesPage;
