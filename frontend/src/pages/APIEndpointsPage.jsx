import { useEffect, useMemo, useState } from "react";

import {
  createAPIEndpoint,
  deleteAPIEndpoint,
  fetchAPIEndpoints,
  updateAPIEndpoint,
} from "../services/apiEndpoints";
import { toUserErrorMessage } from "../utils/apiError";

const defaultForm = {
  name: "",
  url: "",
  method: "POST",
  headers: "{}",
};

function APIEndpointsPage() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingEndpointId, setEditingEndpointId] = useState(null);
  const [form, setForm] = useState(defaultForm);

  const methods = useMemo(() => ["GET", "POST", "PUT", "PATCH", "DELETE"], []);

  async function loadRows() {
    setLoading(true);
    setError("");
    try {
      const data = await fetchAPIEndpoints();
      setRows(data);
    } catch (err) {
      setError(toUserErrorMessage(err, "Could not load API endpoints"));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRows();
  }, []);

  function onChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function closeModal() {
    setModalOpen(false);
    setEditingEndpointId(null);
    setForm(defaultForm);
    setError("");
  }

  function openCreateModal() {
    setEditingEndpointId(null);
    setForm(defaultForm);
    setModalOpen(true);
  }

  function openEditModal(row) {
    setEditingEndpointId(row.id);
    setForm({
      name: row.name || "",
      url: row.url || "",
      method: row.method || "POST",
      headers: JSON.stringify(row.headers || {}, null, 2),
    });
    setModalOpen(true);
    setError("");
  }

  async function onDelete(row) {
    const confirmed = window.confirm(`Delete API endpoint "${row.name}"?`);
    if (!confirmed) {
      return;
    }

    setError("");
    try {
      await deleteAPIEndpoint(row.id);
      await loadRows();
    } catch (err) {
      setError(toUserErrorMessage(err, "Failed to delete API endpoint"));
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError("");

    try {
      let parsedHeaders = {};
      if (form.headers.trim()) {
        parsedHeaders = JSON.parse(form.headers);
      }
      if (typeof parsedHeaders !== "object" || Array.isArray(parsedHeaders) || parsedHeaders === null) {
        setError("Headers must be a valid JSON object");
        setSubmitting(false);
        return;
      }

      const payload = {
        name: form.name.trim(),
        url: form.url.trim(),
        method: form.method,
        headers: parsedHeaders,
      };

      if (editingEndpointId) {
        await updateAPIEndpoint(editingEndpointId, payload);
      } else {
        await createAPIEndpoint(payload);
      }

      closeModal();
      await loadRows();
    } catch (err) {
      setError(toUserErrorMessage(err, `Failed to ${editingEndpointId ? "update" : "create"} API endpoint`));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section>
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">API Endpoints</h1>
          <p className="mt-1 text-sm text-slate-600">Manage OCR provider endpoint definitions.</p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          Add API
        </button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <table className="min-w-full divide-y divide-slate-200">
          <thead className="bg-slate-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Name</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">URL</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Method</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Headers</th>
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-600">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading && (
              <tr>
                <td className="px-4 py-6 text-sm text-slate-500" colSpan={5}>
                  Loading API endpoints...
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td className="px-4 py-6 text-sm text-slate-500" colSpan={5}>
                  No API endpoints found.
                </td>
              </tr>
            )}
            {!loading &&
              rows.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm text-slate-800">{row.name}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">{row.url}</td>
                  <td className="px-4 py-3 text-sm">
                    <span className="inline-flex rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-700">
                      {row.method}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-700">{JSON.stringify(row.headers || {})}</td>
                  <td className="px-4 py-3 text-sm text-slate-700">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(row)}
                        className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(row)}
                        className="rounded border border-rose-300 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {error && <p className="mt-4 text-sm text-red-600">{error}</p>}

      {modalOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4">
          <div className="w-full max-w-xl rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">{editingEndpointId ? "Edit API" : "Add API"}</h2>
            <form className="mt-4 space-y-4" onSubmit={onSubmit}>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="name">
                  Name
                </label>
                <input
                  id="name"
                  name="name"
                  value={form.name}
                  onChange={onChange}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="url">
                  URL
                </label>
                <input
                  id="url"
                  name="url"
                  type="url"
                  value={form.url}
                  onChange={onChange}
                  required
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="method">
                  Method
                </label>
                <select
                  id="method"
                  name="method"
                  value={form.method}
                  onChange={onChange}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                >
                  {methods.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="headers">
                  Headers (JSON)
                </label>
                <textarea
                  id="headers"
                  name="headers"
                  value={form.headers}
                  onChange={onChange}
                  rows={4}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-600 focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
                >
                  {submitting ? "Saving..." : editingEndpointId ? "Update API" : "Save API"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}

export default APIEndpointsPage;
