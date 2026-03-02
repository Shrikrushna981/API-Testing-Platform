function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatValuePreview(value) {
  const maxPreviewChars = 20;

  if (value === null) {
    return "null";
  }

  if (typeof value === "string") {
    const trimmed = value.length > maxPreviewChars ? `${value.slice(0, maxPreviewChars)}...` : value;
    return `\"${trimmed}\"`;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return `[${value.length} items]`;
  }

  if (isObject(value)) {
    return `{${Object.keys(value).length} keys}`;
  }

  return String(value);
}

function JsonNode({ label, value, path, selectedSet, onToggle, onPathSelect }) {
  const currentPath = path ? `${path}.${label}` : label;
  const isArray = Array.isArray(value);
  const objectNode = isObject(value);
  const canExpand = isArray || objectNode;
  const isChecked = selectedSet.has(currentPath);

  return (
    <li className="ml-3 mt-2 border-l border-slate-200 pl-3">
      <label className="flex items-start gap-2 text-sm text-slate-800">
        <input type="checkbox" checked={isChecked} onChange={() => onToggle(currentPath)} className="mt-1" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-900">{label}</span>
            <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-600">{currentPath}</code>
            {onPathSelect && (
              <button
                type="button"
                onClick={() => onPathSelect(currentPath)}
                className="rounded border border-slate-300 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                Use Path
              </button>
            )}
          </div>
          <p className="mt-1 break-all text-xs text-slate-600">{formatValuePreview(value)}</p>
        </div>
      </label>

      {canExpand && (
        <ul className="mt-1">
          {Object.entries(value).map(([childKey, childValue]) => (
            <JsonNode
              key={`${currentPath}.${childKey}`}
              label={childKey}
              value={childValue}
              path={currentPath}
              selectedSet={selectedSet}
              onToggle={onToggle}
              onPathSelect={onPathSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

function JsonTreeSelector({ jsonData, selectedKeys, onChange, onPathSelect, pathPickerTargetLabel }) {
  const selectedSet = new Set(selectedKeys);

  function togglePath(path) {
    const next = new Set(selectedSet);
    if (next.has(path)) {
      next.delete(path);
    } else {
      next.add(path);
    }
    onChange(Array.from(next));
  }

  if (!jsonData || typeof jsonData !== "object") {
    return <p className="text-sm text-slate-500">Upload a valid Truth JSON to render and select full validation paths.</p>;
  }

  return (
    <div className="max-h-[30rem] overflow-auto rounded-lg border border-slate-200 bg-white p-3">
      {onPathSelect && pathPickerTargetLabel && (
        <p className="mb-2 rounded bg-brand-50 px-2 py-1 text-xs text-brand-700">
          Path picker active for: <span className="font-semibold">{pathPickerTargetLabel}</span>
        </p>
      )}
      <ul>
        {Object.entries(jsonData).map(([key, value]) => (
          <JsonNode
            key={key}
            label={key}
            value={value}
            path=""
            selectedSet={selectedSet}
            onToggle={togglePath}
            onPathSelect={onPathSelect}
          />
        ))}
      </ul>
    </div>
  );
}

export default JsonTreeSelector;
