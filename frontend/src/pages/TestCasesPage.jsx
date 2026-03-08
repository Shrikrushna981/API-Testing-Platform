import { useEffect, useMemo, useState } from "react";

import JsonTreeSelector from "../components/JsonTreeSelector";
import { fetchAPIEndpoints } from "../services/apiEndpoints";
import { toUserErrorMessage } from "../utils/apiError";
import {
  createTestCase,
  createScheduledExecution,
  deleteTestCase,
  executeTestCases,
  fetchTestCaseCategories,
  fetchTestCases,
  updateTestCase,
} from "../services/testCases";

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

const NEW_CATEGORY_VALUE = "__new_category__";
const JSON_FILE_EXTENSIONS = [".json"];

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

function hasJsonExtension(fileName) {
  const normalized = (fileName || "").toLowerCase().trim();
  return JSON_FILE_EXTENSIONS.some((ext) => normalized.endsWith(ext));
}

async function parseAndValidateJsonFile(file, label) {
  if (!file) {
    return { ok: false, message: `${label} file is required` };
  }

  if (!hasJsonExtension(file.name)) {
    return {
      ok: false,
      message: `${label} must be a .json file. .txt and other formats are not accepted.`,
    };
  }

  try {
    const fileText = await file.text();
    const parsed = JSON.parse(fileText);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        message: `${label} must contain a valid JSON object`,
      };
    }
    return { ok: true, parsed };
  } catch (_err) {
    return {
      ok: false,
      message: `${label} is not valid JSON. Fix JSON format and re-upload.`,
    };
  }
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
  const [categories, setCategories] = useState([]);
  const [testCases, setTestCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editingTestCaseId, setEditingTestCaseId] = useState(null);
  const [editingSubmitting, setEditingSubmitting] = useState(false);
  const [selectedCaseIds, setSelectedCaseIds] = useState([]);
  const [executionDescription, setExecutionDescription] = useState("");
  const [showScheduleForm, setShowScheduleForm] = useState(false);
  const [scheduleType, setScheduleType] = useState("DAILY");
  const [scheduleIntervalDays, setScheduleIntervalDays] = useState("2");
  const [scheduleRunDate, setScheduleRunDate] = useState("");
  const [scheduleRunTime, setScheduleRunTime] = useState("");
  const [scheduleDescription, setScheduleDescription] = useState("");
  const [scheduling, setScheduling] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [name, setName] = useState("");
  const [selectedCategoryValue, setSelectedCategoryValue] = useState("");
  const [newCategoryName, setNewCategoryName] = useState("");
  const [apiEndpointId, setApiEndpointId] = useState("");
  const [requestFile, setRequestFile] = useState(null);
  const [truthFile, setTruthFile] = useState(null);
  const [truthJsonData, setTruthJsonData] = useState(null);
  const [selectedKeys, setSelectedKeys] = useState([]);
  const [specialCases, setSpecialCases] = useState(initialSpecialCases);
  const [pathPickerTarget, setPathPickerTarget] = useState("");
  const [pathPickerMessage, setPathPickerMessage] = useState("");
  const [editName, setEditName] = useState("");
  const [editCategoryId, setEditCategoryId] = useState("");
  const [editApiEndpointId, setEditApiEndpointId] = useState("");
  const [editIsActive, setEditIsActive] = useState(true);
  const [editValidationRulesText, setEditValidationRulesText] = useState("");
  const [editSpecialCasesText, setEditSpecialCasesText] = useState("{}");
  const [collapsedCategories, setCollapsedCategories] = useState({});

  const selectedCount = useMemo(() => selectedKeys.length, [selectedKeys]);
  const groupedTestCases = useMemo(() => {
    const grouped = {};
    for (const testCase of testCases) {
      const category = testCase.category_name || "Uncategorized";
      if (!grouped[category]) {
        grouped[category] = [];
      }
      grouped[category].push(testCase);
    }
    return Object.entries(grouped).sort(([a], [b]) => a.localeCompare(b));
  }, [testCases]);
  const activePathTargetLabel = useMemo(
    () => pathPickerTargets.find((item) => item.value === pathPickerTarget)?.label || "",
    [pathPickerTarget]
  );
  const allVisibleSelected = useMemo(() => {
    if (testCases.length === 0) {
      return false;
    }
    return testCases.every((testCase) => selectedCaseIds.includes(testCase.id));
  }, [selectedCaseIds, testCases]);

  useEffect(() => {
    loadData();
  }, []);

  async function loadData() {
    setError("");
    setLoading(true);
    try {
      const [apiData, categoryData, caseData] = await Promise.all([
        fetchAPIEndpoints(),
        fetchTestCaseCategories(),
        fetchTestCases(),
      ]);

      setApiOptions(apiData);
      setCategories(categoryData);
      setTestCases(caseData);
      setSelectedCaseIds((prev) => prev.filter((caseId) => caseData.some((item) => item.id === caseId)));

      if (caseData.length === 0) {
        setShowCreateForm(true);
      }
    } catch (err) {
      setError(toUserErrorMessage(err, "Failed to load test case data"));
    } finally {
      setLoading(false);
    }
  }

  async function onTruthFileChange(event) {
    const file = event.target.files?.[0] || null;
    setTruthFile(file);
    setTruthJsonData(null);
    setSelectedKeys([]);
    setPathPickerMessage("");

    if (!file) {
      return;
    }

    const validation = await parseAndValidateJsonFile(file, "Truth/response file");
    if (!validation.ok) {
      setError(validation.message);
      return;
    }
    setError("");
    setTruthJsonData(validation.parsed);
  }

  async function onRequestFileChange(event) {
    const file = event.target.files?.[0] || null;
    setRequestFile(file);
    if (!file) {
      return;
    }
    const validation = await parseAndValidateJsonFile(file, "Request file");
    if (!validation.ok) {
      setError(validation.message);
      return;
    }
    setError("");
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
    setSelectedCategoryValue("");
    setNewCategoryName("");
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

  function toggleTestCaseSelection(testCaseId) {
    setSelectedCaseIds((prev) => {
      if (prev.includes(testCaseId)) {
        return prev.filter((id) => id !== testCaseId);
      }
      return [...prev, testCaseId];
    });
  }

  function toggleSelectAll() {
    if (allVisibleSelected) {
      setSelectedCaseIds([]);
      return;
    }
    setSelectedCaseIds(testCases.map((testCase) => testCase.id));
  }

  function isCategoryFullySelected(categoryCases) {
    return categoryCases.length > 0 && categoryCases.every((testCase) => selectedCaseIds.includes(testCase.id));
  }

  function toggleCategorySelection(categoryCases) {
    const categoryCaseIds = categoryCases.map((testCase) => testCase.id);
    const fullySelected = isCategoryFullySelected(categoryCases);

    setSelectedCaseIds((prev) => {
      if (fullySelected) {
        return prev.filter((id) => !categoryCaseIds.includes(id));
      }
      const nextSet = new Set(prev);
      for (const id of categoryCaseIds) {
        nextSet.add(id);
      }
      return Array.from(nextSet);
    });
  }

  function isCategoryCollapsed(categoryName) {
    return Boolean(collapsedCategories[categoryName]);
  }

  function toggleCategoryCollapse(categoryName) {
    setCollapsedCategories((prev) => ({
      ...prev,
      [categoryName]: !prev[categoryName],
    }));
  }

  function openEditForm(testCase) {
    setEditingTestCaseId(testCase.id);
    setEditName(testCase.name || "");
    setEditCategoryId(String(testCase.category_id || ""));
    setEditApiEndpointId(String(testCase.api_endpoint_id || ""));
    setEditIsActive(Boolean(testCase.is_active));
    setEditValidationRulesText((testCase.validation_rules || []).join("\n"));
    setEditSpecialCasesText(JSON.stringify(testCase.special_cases || {}, null, 2));
    setShowEditForm(true);
    setError("");
    setSuccess("");
  }

  function closeEditForm() {
    setShowEditForm(false);
    setEditingTestCaseId(null);
    setEditName("");
    setEditCategoryId("");
    setEditApiEndpointId("");
    setEditIsActive(true);
    setEditValidationRulesText("");
    setEditSpecialCasesText("{}");
  }

  async function onUpdateTestCase(event) {
    event.preventDefault();
    if (!editingTestCaseId) {
      return;
    }
    if (!editName.trim()) {
      setError("Test case name is required");
      return;
    }
    if (!editCategoryId) {
      setError("Category is required");
      return;
    }
    if (!editApiEndpointId) {
      setError("API endpoint is required");
      return;
    }

    let parsedSpecialCases = {};
    try {
      parsedSpecialCases = editSpecialCasesText.trim() ? JSON.parse(editSpecialCasesText) : {};
    } catch (_err) {
      setError("Special cases must be valid JSON");
      return;
    }

    setError("");
    setSuccess("");
    setEditingSubmitting(true);
    try {
      await updateTestCase(editingTestCaseId, {
        name: editName.trim(),
        category_id: Number(editCategoryId),
        api_endpoint_id: Number(editApiEndpointId),
        validation_rules: parsePathList(editValidationRulesText),
        special_cases: parsedSpecialCases,
        is_active: editIsActive,
      });
      setSuccess(`Test case ${editingTestCaseId} updated`);
      closeEditForm();
      await loadData();
    } catch (err) {
      setError(toUserErrorMessage(err, "Failed to update test case"));
    } finally {
      setEditingSubmitting(false);
    }
  }

  async function onDeleteTestCase(testCase) {
    const confirmed = window.confirm(`Delete test case "${testCase.name}"?`);
    if (!confirmed) {
      return;
    }

    setError("");
    setSuccess("");
    try {
      await deleteTestCase(testCase.id);
      setSuccess(`Test case ${testCase.id} deleted`);
      setSelectedCaseIds((prev) => prev.filter((id) => id !== testCase.id));
      await loadData();
    } catch (err) {
      setError(toUserErrorMessage(err, "Failed to delete test case"));
    }
  }

  async function onExecuteSelected() {
    if (selectedCaseIds.length === 0) {
      return;
    }

    if (!executionDescription.trim()) {
      setError("Execution description is required");
      return;
    }
    if (executionDescription.trim().length > 1024) {
      setError("Execution description cannot exceed 1024 characters");
      return;
    }

    setError("");
    setSuccess("");
    try {
      const result = await executeTestCases(selectedCaseIds, executionDescription.trim());
      setSuccess(
        `Execution run ${result.execution_run_id} started. Estimated completion ${result.estimated_seconds_min}-${result.estimated_seconds_max} seconds (${selectedCaseIds.length} test case(s) x 15-20s). Check Execution Results page.`
      );
    } catch (err) {
      setError(toUserErrorMessage(err, "Failed to execute selected test cases"));
    }
  }

  async function onCreateSchedule() {
    if (selectedCaseIds.length === 0) {
      setError("Select at least one test case or category before scheduling");
      return;
    }
    if (!scheduleDescription.trim()) {
      setError("Schedule description is required");
      return;
    }
    if (scheduleDescription.trim().length > 1024) {
      setError("Schedule description cannot exceed 1024 characters");
      return;
    }
    if (!scheduleRunTime) {
      setError("Schedule execution time is required");
      return;
    }
    if (scheduleType === "EVERY_N_DAYS" && Number(scheduleIntervalDays) < 1) {
      setError("Every N days must be at least 1");
      return;
    }
    if (scheduleType === "ONCE" && !scheduleRunDate) {
      setError("Please select a fixed day for one-time schedule");
      return;
    }
    if (scheduleType === "ONCE" && scheduleRunDate && scheduleRunTime) {
      const combined = new Date(`${scheduleRunDate}T${scheduleRunTime}:00Z`);
      if (Number.isNaN(combined.getTime()) || combined.getTime() <= Date.now()) {
        setError("One-time schedule must be in the future (UTC)");
        return;
      }
    }

    setError("");
    setSuccess("");
    setScheduling(true);
    try {
      const payload = {
        test_case_ids: selectedCaseIds,
        schedule_type: scheduleType,
        run_time: scheduleRunTime,
        description: scheduleDescription.trim(),
      };
      if (scheduleType === "EVERY_N_DAYS") {
        payload.interval_days = Number(scheduleIntervalDays);
      }
      if (scheduleType === "ONCE") {
        payload.run_date = scheduleRunDate;
      }

      const created = await createScheduledExecution(payload);
      setSuccess(`Schedule created (ID: ${created.id})`);
      setShowScheduleForm(false);
      setScheduleDescription("");
      setScheduleRunDate("");
      setScheduleRunTime("");
    } catch (err) {
      setError(toUserErrorMessage(err, "Failed to create schedule"));
    } finally {
      setScheduling(false);
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    setSuccess("");

    if (!apiEndpointId || !requestFile || !truthFile) {
      setError("Please complete all required fields");
      return;
    }

    const requestValidation = await parseAndValidateJsonFile(requestFile, "Request file");
    if (!requestValidation.ok) {
      setError(requestValidation.message);
      return;
    }
    const truthValidation = await parseAndValidateJsonFile(truthFile, "Truth/response file");
    if (!truthValidation.ok) {
      setError(truthValidation.message);
      return;
    }

    if (!selectedCategoryValue) {
      setError("Please select a category");
      return;
    }

    if (selectedCategoryValue === NEW_CATEGORY_VALUE && !newCategoryName.trim()) {
      setError("Please provide a new category name");
      return;
    }

    const specialCasesPayload = buildSpecialCasesPayload(specialCases);
    if (specialCasesPayload.aadhaar_masking.enabled) {
      if (
        specialCasesPayload.aadhaar_masking.base64_fields.length === 0 ||
        specialCasesPayload.aadhaar_masking.aadhaar_number_fields.length === 0
      ) {
        setError("For Aadhaar masking, provide at least one base64 field path and one Aadhaar number field path");
        return;
      }
    }
    if (specialCasesPayload.watermarking.enabled) {
      if (specialCasesPayload.watermarking.base64_fields.length === 0) {
        setError("For watermarking, provide at least one base64 field path");
        return;
      }
      if (!specialCasesPayload.watermarking.watermark_text) {
        setError("For watermarking, watermark text is required");
        return;
      }
      if (
        Number.isNaN(specialCasesPayload.watermarking.threshold) ||
        specialCasesPayload.watermarking.threshold < 0 ||
        specialCasesPayload.watermarking.threshold > 1
      ) {
        setError("Watermark threshold must be between 0 and 1");
        return;
      }
    }
    const selectedCategory = categories.find((item) => String(item.id) === selectedCategoryValue);

    setSubmitting(true);
    try {
      const response = await createTestCase({
        name: name.trim(),
        categoryId: selectedCategory ? selectedCategory.id : undefined,
        categoryName: selectedCategoryValue === NEW_CATEGORY_VALUE ? newCategoryName.trim() : undefined,
        apiEndpointId: Number(apiEndpointId),
        requestFile,
        truthFile,
        validationRules: selectedKeys,
        specialCases: specialCasesPayload,
      });

      setSuccess(`Test case created (ID: ${response.test_case.id})`);
      resetForm();
      await loadData();
      setShowCreateForm(false);
    } catch (err) {
      setError(toUserErrorMessage(err, "Failed to create test case"));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="max-w-5xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Test Cases</h1>
        <p className="mt-1 text-sm text-slate-600">
          Select categories or individual test cases for execution, or add a new test case.
        </p>
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4">
        <label className="mb-1 block text-sm font-medium text-slate-700">Execution Description</label>
        <input
          type="text"
          value={executionDescription}
          onChange={(event) => setExecutionDescription(event.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          placeholder="Regression run for OCR responses after masking changes"
        />
      </div>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onExecuteSelected}
          disabled={selectedCaseIds.length === 0 || loading}
          className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
        >
          {`Execute${selectedCaseIds.length ? ` (${selectedCaseIds.length})` : ""}`}
        </button>
        <button
          type="button"
          onClick={() => setShowScheduleForm((prev) => !prev)}
          disabled={loading || selectedCaseIds.length === 0}
          className="rounded-lg border border-brand-600 bg-white px-5 py-2 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-60"
        >
          {showScheduleForm ? "Close Schedule" : "Schedule Execution"}
        </button>
        <button
          type="button"
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
        >
          {showCreateForm ? "Close form" : "Add a test case"}
        </button>
      </div>

      {showScheduleForm && (
        <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Schedule Execution</h2>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Schedule Type</label>
            <select
              value={scheduleType}
              onChange={(event) => setScheduleType(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="DAILY">Execute everyday</option>
              <option value="EVERY_N_DAYS">Execute every __ days</option>
              <option value="ONCE">Execute once on fixed day</option>
            </select>
          </div>

          {scheduleType === "EVERY_N_DAYS" && (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Every how many days?</label>
              <input
                type="number"
                min="1"
                value={scheduleIntervalDays}
                onChange={(event) => setScheduleIntervalDays(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          {scheduleType === "ONCE" && (
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Fixed Day</label>
              <input
                type="date"
                value={scheduleRunDate}
                onChange={(event) => setScheduleRunDate(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Execution Time (UTC)</label>
            <input
              type="time"
              value={scheduleRunTime}
              onChange={(event) => setScheduleRunTime(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Schedule Description</label>
            <input
              type="text"
              value={scheduleDescription}
              onChange={(event) => setScheduleDescription(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              placeholder="Nightly OCR regression schedule"
            />
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onCreateSchedule}
              disabled={scheduling}
              className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              {scheduling ? "Scheduling..." : "Create Schedule"}
            </button>
            <button
              type="button"
              onClick={() => setShowScheduleForm(false)}
              className="rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <input type="checkbox" checked={allVisibleSelected} onChange={toggleSelectAll} />
          <span className="text-sm font-medium text-slate-700">Select all categories and test cases</span>
        </div>

        {loading && <p className="text-sm text-slate-500">Loading test cases...</p>}
        {!loading && groupedTestCases.length === 0 && (
          <p className="text-sm text-slate-500">No test cases found. Click "Add a test case" to create one.</p>
        )}

        {!loading && groupedTestCases.length > 0 && (
          <div className="space-y-4">
            {groupedTestCases.map(([categoryName, categoryCases]) => (
              <div key={categoryName} className="rounded-lg border border-slate-200">
                <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2">
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <input
                        type="checkbox"
                        checked={isCategoryFullySelected(categoryCases)}
                        onChange={() => toggleCategorySelection(categoryCases)}
                      />
                      {categoryName}
                    </label>
                    <span className="text-xs text-slate-600">{categoryCases.length} test case(s)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleCategoryCollapse(categoryName)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {isCategoryCollapsed(categoryName) ? "Expand" : "Minimize"}
                  </button>
                </div>
                {!isCategoryCollapsed(categoryName) && (
                  <div className="divide-y divide-slate-100">
                    {categoryCases.map((testCase) => (
                      <label key={testCase.id} className="flex items-start gap-3 px-4 py-3 text-sm hover:bg-slate-50">
                        <input
                          type="checkbox"
                          checked={selectedCaseIds.includes(testCase.id)}
                          onChange={() => toggleTestCaseSelection(testCase.id)}
                          className="mt-1"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{testCase.name}</p>
                          <p className="text-xs text-slate-600">
                            API ID: {testCase.api_endpoint_id} | Validation Keys: {testCase.validation_rules?.length || 0} |
                            {testCase.is_active ? " Active" : " Inactive"}
                          </p>
                        </div>
                        <div className="ml-auto flex items-center gap-2">
                          <button
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={(event) => {
                              event.preventDefault();
                              openEditForm(testCase);
                            }}
                            className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={(event) => {
                              event.preventDefault();
                              onDeleteTestCase(testCase);
                            }}
                            className="rounded border border-rose-300 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                          >
                            Delete
                          </button>
                        </div>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {showCreateForm && (
        <form onSubmit={onSubmit} className="space-y-6">
          <div className="grid gap-4 rounded-xl border border-slate-200 bg-white p-5 md:grid-cols-2">
            <div>
              <label htmlFor="name" className="mb-1 block text-sm font-medium text-slate-700">
                Test Case Name (Optional)
              </label>
              <input
                id="name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                placeholder="If blank, auto-generated from category"
              />
            </div>

            <div>
              <label htmlFor="category" className="mb-1 block text-sm font-medium text-slate-700">
                Category
              </label>
              <select
                id="category"
                value={selectedCategoryValue}
                onChange={(event) => setSelectedCategoryValue(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                required
              >
                <option value="">Choose category</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
                <option value={NEW_CATEGORY_VALUE}>+ Add new category</option>
              </select>
            </div>

            {selectedCategoryValue === NEW_CATEGORY_VALUE && (
              <div className="md:col-span-2">
                <label htmlFor="newCategory" className="mb-1 block text-sm font-medium text-slate-700">
                  New Category Name
                </label>
                <input
                  id="newCategory"
                  value={newCategoryName}
                  onChange={(event) => setNewCategoryName(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="Aadhaar OCR"
                  required
                />
              </div>
            )}

            <div>
              <label htmlFor="apiEndpointId" className="mb-1 block text-sm font-medium text-slate-700">
                Select API Endpoint
              </label>
              <select
                id="apiEndpointId"
                value={apiEndpointId}
                onChange={(event) => setApiEndpointId(event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                disabled={loading}
                required
              >
                <option value="">{loading ? "Loading APIs..." : "Choose API"}</option>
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
                onChange={onRequestFileChange}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                required
              />
              <p className="mt-1 text-xs text-slate-500">Only `.json` files are accepted.</p>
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
              <p className="mt-1 text-xs text-slate-500">Only `.json` files are accepted.</p>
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
            {selectedKeys.length > 0 && <p className="mt-3 text-xs text-slate-600">{selectedKeys.join(", ")}</p>}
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
                Provide response dot-paths for masked image base64 fields and Aadhaar number fields (comma or newline
                separated).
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
                Provide watermarked base64 response field path(s) and watermark text. OCR raw text must match watermark at
                ~80%.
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
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg border border-slate-300 bg-white px-5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {showEditForm && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-2xl rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">Edit Test Case</h2>
            <form className="mt-4 space-y-4" onSubmit={onUpdateTestCase}>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Name</label>
                <input
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  required
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Category</label>
                  <select
                    value={editCategoryId}
                    onChange={(event) => setEditCategoryId(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  >
                    <option value="">Choose category</option>
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">API Endpoint</label>
                  <select
                    value={editApiEndpointId}
                    onChange={(event) => setEditApiEndpointId(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    required
                  >
                    <option value="">Choose API</option>
                    {apiOptions.map((api) => (
                      <option key={api.id} value={api.id}>
                        {api.name} ({api.method})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Validation Rules (one path per line)</label>
                <textarea
                  rows={4}
                  value={editValidationRulesText}
                  onChange={(event) => setEditValidationRulesText(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Special Cases (JSON)</label>
                <textarea
                  rows={8}
                  value={editSpecialCasesText}
                  onChange={(event) => setEditSpecialCasesText(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
                />
              </div>

              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={editIsActive}
                  onChange={(event) => setEditIsActive(event.target.checked)}
                />
                Active
              </label>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeEditForm}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editingSubmitting}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {editingSubmitting ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {error && <p className="text-sm text-red-600">{error}</p>}
      {success && <p className="text-sm text-emerald-700">{success}</p>}
    </section>
  );
}

export default TestCasesPage;
