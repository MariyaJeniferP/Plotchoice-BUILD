"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  History,
  Loader2,
  MapPin,
  Package,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type { Unit } from "@/generated/prisma/enums";
import { QuickAdjustNumberInput } from "@/components/ui/QuickAdjustNumberInput";
import { ThemedSelect } from "@/components/ui/ThemedSelect";
import { formatINR } from "@/lib/cost";
import type { MaterialDTO } from "@/lib/materials";
import { UNIT_LABELS, UNIT_OPTIONS } from "@/lib/validation/boq";
import {
  getTodayDateString,
  MATERIAL_CATEGORIES,
  materialSchema,
} from "@/lib/validation/material";

type FieldName =
  | "name"
  | "category"
  | "unit"
  | "location"
  | "rate"
  | "effectiveDate";

type FieldErrors = Partial<Record<FieldName, string>>;

interface MaterialsManagerProps {
  initialMaterials: MaterialDTO[];
  canManage?: boolean;
}

function createEmptyForm() {
  return {
    name: "",
    category: "Cement & Concrete",
    unit: "BAG" as Unit,
    location: "Standard",
    rate: "",
    effectiveDate: getTodayDateString(),
    isActive: true,
  };
}

export function MaterialsManager({
  initialMaterials,
  canManage = true,
}: MaterialsManagerProps) {
  const router = useRouter();
  const [materials, setMaterials] = useState<MaterialDTO[]>(initialMaterials);
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  // Add / Edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<MaterialDTO | null>(null);
  const [form, setForm] = useState(createEmptyForm);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Rate history modal
  const [historyMaterial, setHistoryMaterial] = useState<MaterialDTO | null>(
    null
  );

  // Delete modal
  const [deleting, setDeleting] = useState<MaterialDTO | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    for (const m of materials) set.add(m.category);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [materials]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return materials.filter((m) => {
      if (categoryFilter !== "ALL" && m.category !== categoryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        (m.latestLocation ?? "").toLowerCase().includes(q) ||
        UNIT_LABELS[m.unit].toLowerCase().includes(q)
      );
    });
  }, [materials, query, categoryFilter]);

  function openAdd() {
    setEditing(null);
    setForm(createEmptyForm());
    setFieldErrors({});
    setFormError(null);
    setEditorOpen(true);
  }

  function openEdit(material: MaterialDTO) {
    setEditing(material);
    setForm({
      name: material.name,
      category: material.category,
      unit: material.unit,
      location: material.latestLocation ?? "Standard",
      rate: material.latestRate !== null ? String(material.latestRate) : "",
      effectiveDate: getTodayDateString(),
      isActive: material.isActive,
    });
    setFieldErrors({});
    setFormError(null);
    setEditorOpen(true);
  }

  function closeEditor() {
    if (isSaving) return;
    setEditorOpen(false);
    setEditing(null);
    setFieldErrors({});
    setFormError(null);
  }

  function updateField<K extends keyof ReturnType<typeof createEmptyForm>>(
    key: K,
    value: ReturnType<typeof createEmptyForm>[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key as FieldName]) {
      setFieldErrors((prev) => ({ ...prev, [key]: undefined }));
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = materialSchema.safeParse({
      name: form.name,
      category: form.category,
      unit: form.unit,
      location: form.location,
      rate: form.rate,
      effectiveDate: form.effectiveDate,
      isActive: form.isActive,
    });

    if (!parsed.success) {
      const nextErrors: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as FieldName | undefined;
        if (key && !nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setFieldErrors(nextErrors);
      setFormError("Please fix the highlighted fields and try again.");
      return;
    }

    setIsSaving(true);
    try {
      const isEdit = Boolean(editing);
      const url = isEdit ? `/api/materials/${editing!.id}` : "/api/materials";
      const method = isEdit ? "PATCH" : "POST";

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });

      const data = await response.json().catch(() => null);
      if (!response.ok) {
        if (data?.fieldErrors) {
          setFieldErrors({
            name: data.fieldErrors.name?.[0],
            category: data.fieldErrors.category?.[0],
            unit: data.fieldErrors.unit?.[0],
            location: data.fieldErrors.location?.[0],
            rate: data.fieldErrors.rate?.[0],
            effectiveDate: data.fieldErrors.effectiveDate?.[0],
          });
        }
        setFormError(
          data?.error ??
            `Unable to ${isEdit ? "update" : "add"} material right now.`
        );
        return;
      }

      if (data?.material) {
        if (isEdit) {
          setMaterials((prev) =>
            prev
              .map((m) => (m.id === data.material.id ? data.material : m))
              .sort((a, b) => a.name.localeCompare(b.name))
          );
        } else {
          setMaterials((prev) =>
            [...prev, data.material].sort((a, b) =>
              a.name.localeCompare(b.name)
            )
          );
        }
      }

      setEditorOpen(false);
      setEditing(null);
      router.refresh();
    } catch {
      setFormError(
        "Unable to reach the server. Please check your connection and try again."
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deleting) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/materials/${deleting.id}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setDeleteError(data?.error ?? "Unable to delete this material.");
        return;
      }
      setMaterials((prev) => prev.filter((m) => m.id !== deleting.id));
      setDeleting(null);
      router.refresh();
    } catch {
      setDeleteError("Network error while deleting material. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function inputClass(field: FieldName) {
    return `block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:outline-none focus:ring-2 ${
      fieldErrors[field]
        ? "border-red-400 focus:border-red-500 focus:ring-red-100"
        : "border-slate-300 focus:border-amber-500 focus:ring-amber-500/20"
    }`;
  }

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1 sm:max-w-md">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search material, category, unit, or location..."
              aria-label="Search materials"
              className="block w-full rounded-lg border border-slate-300 bg-white py-2 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
            />
          </div>

          {uniqueCategories.length > 1 && (
            <div className="w-full sm:w-52">
              <ThemedSelect
                ariaLabel="Filter materials by category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                size="sm"
                options={[
                  { value: "ALL", label: "All categories" },
                  ...uniqueCategories.map((cat) => ({
                    value: cat,
                    label: cat,
                  })),
                ]}
              />
            </div>
          )}
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-xs transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Material
          </button>
        )}
      </div>

      {/* Empty state */}
      {materials.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <Package className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-semibold text-slate-900">
            No materials in catalogue
          </h2>
          <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-600">
            Add construction materials and unit rates to quickly auto-fill BOQ
            items across your projects.
          </p>
          {canManage && (
            <button
              type="button"
              onClick={openAdd}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-xs transition hover:bg-amber-400"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add first material
            </button>
          )}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
          <p className="text-sm font-semibold text-slate-900">
            No matching materials found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search or selecting a different category.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-950 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  <tr>
                    <th className="px-5 py-3.5">Material</th>
                    <th className="px-4 py-3.5">Category</th>
                    <th className="px-4 py-3.5">Unit</th>
                    <th className="px-4 py-3.5">Location</th>
                    <th className="px-4 py-3.5 text-right">Current Rate</th>
                    <th className="px-4 py-3.5">Effective Date</th>
                    <th className="px-4 py-3.5 text-center">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filtered.map((material) => (
                    <tr
                      key={material.id}
                      className="transition hover:bg-amber-50/35"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                            <Package className="h-4 w-4" aria-hidden="true" />
                          </div>
                          <span className="font-semibold text-slate-900">
                            {material.name}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex whitespace-nowrap rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                          {material.category}
                        </span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap font-medium text-slate-700">
                        {UNIT_LABELS[material.unit]}
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-600">
                        <span className="inline-flex items-center gap-1">
                          <MapPin
                            className="h-3.5 w-3.5 shrink-0 text-slate-400"
                            aria-hidden="true"
                          />
                          {material.latestLocation ?? "—"}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-right whitespace-nowrap font-bold text-slate-900 tabular-nums">
                        {material.latestRate !== null
                          ? formatINR(material.latestRate)
                          : "—"}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                        {material.latestEffectiveDate ?? "—"}
                      </td>
                      <td className="px-4 py-4 text-center">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            material.isActive
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border border-slate-200 bg-slate-100 text-slate-600"
                          }`}
                        >
                          {material.isActive ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setHistoryMaterial(material)}
                            title={`View rate history for ${material.name}`}
                            aria-label={`View rate history for ${material.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                          >
                            <History className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{material.rateCount}</span>
                          </button>
                          {canManage && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEdit(material)}
                                title={`Edit ${material.name}`}
                                aria-label={`Edit ${material.name}`}
                                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setDeleteError(null);
                                  setDeleting(material);
                                }}
                                title={`Delete ${material.name}`}
                                aria-label={`Delete ${material.name}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile cards */}
          <div className="grid grid-cols-1 gap-4 md:hidden">
            {filtered.map((material) => (
              <article
                key={material.id}
                className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">
                      {material.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {material.category}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      material.isActive
                        ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border border-slate-200 bg-slate-100 text-slate-600"
                    }`}
                  >
                    {material.isActive ? "Active" : "Inactive"}
                  </span>
                </div>

                <dl className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/90 p-3 text-xs">
                  <div>
                    <dt className="text-[10px] uppercase tracking-wider text-slate-500">
                      Unit
                    </dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {UNIT_LABELS[material.unit]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-wider text-slate-500">
                      Location
                    </dt>
                    <dd className="mt-0.5 flex items-center gap-1 font-medium text-slate-700">
                      <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {material.latestLocation ?? "—"}
                      </span>
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-[10px] uppercase tracking-wider text-slate-500">
                      Rate
                    </dt>
                    <dd className="mt-0.5 font-bold text-slate-900 tabular-nums">
                      {material.latestRate !== null
                        ? formatINR(material.latestRate)
                        : "—"}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setHistoryMaterial(material)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <History className="h-3.5 w-3.5" aria-hidden="true" />
                    History ({material.rateCount})
                  </button>
                  {canManage && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(material)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeleting(material);
                        }}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50"
                        aria-label={`Delete ${material.name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {/* Add / Edit Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="material-modal-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={closeEditor}
          />
          <div className="relative z-10 max-h-[92vh] w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 bg-slate-950 px-6 py-4 text-white">
              <div>
                <h2
                  id="material-modal-title"
                  className="text-base font-semibold text-white"
                >
                  {editing ? "Edit Material & Rate" : "Add New Material"}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {editing
                    ? "Updates create/edit a rate snapshot without altering existing BOQ items."
                    : "Add a reusable material and its current market rate."}
                </p>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={closeEditor}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              noValidate
              className="max-h-[calc(92vh-72px)] space-y-5 overflow-y-auto p-6"
            >
              {formError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Material Details
                </p>
                <div>
                  <label
                    htmlFor="mat-name"
                    className="mb-1.5 block text-sm font-medium text-slate-800"
                  >
                    Material name <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="mat-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => updateField("name", e.target.value)}
                    placeholder="e.g. Cement, M-Sand, Steel"
                    aria-invalid={Boolean(fieldErrors.name)}
                    className={inputClass("name")}
                  />
                  {fieldErrors.name && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="mat-category"
                      className="mb-1.5 block text-sm font-medium text-slate-800"
                    >
                      Category <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="mat-category"
                      list="mat-category-options"
                      type="text"
                      required
                      value={form.category}
                      onChange={(e) => updateField("category", e.target.value)}
                      placeholder="Cement & Concrete"
                      aria-invalid={Boolean(fieldErrors.category)}
                      className={inputClass("category")}
                    />
                    <datalist id="mat-category-options">
                      {MATERIAL_CATEGORIES.map((cat) => (
                        <option key={cat} value={cat} />
                      ))}
                    </datalist>
                    {fieldErrors.category && (
                      <p className="mt-1 text-xs text-red-600">
                        {fieldErrors.category}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="mat-unit"
                      className="mb-1.5 block text-sm font-medium text-slate-800"
                    >
                      Unit <span className="text-red-500">*</span>
                    </label>
                    <ThemedSelect
                      id="mat-unit"
                      value={form.unit}
                      onChange={(val) => updateField("unit", val as Unit)}
                      invalid={Boolean(fieldErrors.unit)}
                      options={UNIT_OPTIONS.map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                      }))}
                    />
                    {fieldErrors.unit && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.unit}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-4 border-t border-slate-100 pt-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Pricing &amp; Location
                </p>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="mat-location"
                      className="mb-1.5 block text-sm font-medium text-slate-800"
                    >
                      Location <span className="text-red-500">*</span>
                    </label>
                    <input
                      id="mat-location"
                      type="text"
                      required
                      value={form.location}
                      onChange={(e) => updateField("location", e.target.value)}
                      placeholder="Standard or Coimbatore"
                      aria-invalid={Boolean(fieldErrors.location)}
                      className={inputClass("location")}
                    />
                    {fieldErrors.location && (
                      <p className="mt-1 text-xs text-red-600">
                        {fieldErrors.location}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="mat-rate"
                      className="mb-1.5 block text-sm font-medium text-slate-800"
                    >
                      Rate (₹) <span className="text-red-500">*</span>
                    </label>
                    <QuickAdjustNumberInput
                      id="mat-rate"
                      ariaLabel="material rate"
                      value={form.rate}
                      onChange={(val) => updateField("rate", val)}
                      steps={[1, 10, 50, 100]}
                      decimals={2}
                      min={0}
                      max={999_999_999_999.99}
                      step="0.01"
                      inputMode="decimal"
                      required
                      placeholder="400.00"
                      invalid={Boolean(fieldErrors.rate)}
                    />
                    {fieldErrors.rate && (
                      <p className="mt-1 text-xs text-red-600">{fieldErrors.rate}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 sm:items-end">
                  <div>
                    <label
                      htmlFor="mat-date"
                      className="mb-1.5 block text-sm font-medium text-slate-800"
                    >
                      Effective date
                    </label>
                    <input
                      id="mat-date"
                      type="date"
                      value={form.effectiveDate}
                      onChange={(e) =>
                        updateField("effectiveDate", e.target.value)
                      }
                      className={inputClass("effectiveDate")}
                    />
                    {fieldErrors.effectiveDate && (
                      <p className="mt-1 text-xs text-red-600">
                        {fieldErrors.effectiveDate}
                      </p>
                    )}
                  </div>

                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) =>
                        updateField("isActive", e.target.checked)
                      }
                      className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
                    />
                    Active in BOQ selector
                  </label>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={closeEditor}
                  className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-slate-950 shadow-xs transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="h-4 w-4" aria-hidden="true" />
                  )}
                  {isSaving
                    ? "Saving..."
                    : editing
                      ? "Save changes"
                      : "Add material"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Rate History Modal */}
      {historyMaterial && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rate-history-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setHistoryMaterial(null)}
          />
          <div className="relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-start justify-between gap-4 bg-slate-950 px-5 py-4 text-white">
              <div>
                <h2
                  id="rate-history-title"
                  className="text-base font-semibold text-white"
                >
                  Rate History
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  {historyMaterial.name} &middot;{" "}
                  {UNIT_LABELS[historyMaterial.unit]} ({historyMaterial.rateCount}{" "}
                  {historyMaterial.rateCount === 1 ? "record" : "records"})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryMaterial(null)}
                aria-label="Close rate history"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto px-5 py-2">
              {historyMaterial.rates.map((r, idx) => {
                const prevRate = historyMaterial.rates[idx + 1]?.rate;
                const delta =
                  prevRate !== undefined
                    ? Math.round((r.rate - prevRate) * 100) / 100
                    : null;

                return (
                  <div
                    key={r.id}
                    className="flex items-center justify-between gap-3 py-3.5 text-sm"
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                          idx === 0
                            ? "bg-amber-500 ring-4 ring-amber-100"
                            : "bg-slate-300"
                        }`}
                        aria-hidden="true"
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-slate-900">
                            {r.location}
                          </p>
                          {idx === 0 && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Latest
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          Effective {r.effectiveDate}
                        </p>
                      </div>
                    </div>

                    <div className="text-right tabular-nums">
                      <p className="font-bold text-slate-900">
                        {formatINR(r.rate)}
                      </p>
                      {delta !== null && delta !== 0 && (
                        <p
                          className={`text-[11px] font-medium ${
                            delta > 0 ? "text-red-600" : "text-emerald-600"
                          }`}
                        >
                          {delta > 0 ? "+" : ""}
                          {formatINR(delta)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-material-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => {
              if (!isDeleting) setDeleting(null);
            }}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleting(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <h2
              id="delete-material-title"
              className="mt-4 text-lg font-semibold text-slate-900"
            >
              Delete material?
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Delete{" "}
              <span className="font-semibold text-slate-900">
                {deleting.name}
              </span>{" "}
              from the catalogue? Existing BOQ items that used this material
              will keep their saved rates and amounts intact.
            </p>
            {deleteError && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{deleteError}</span>
              </div>
            )}
            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleting(null)}
                className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-70"
              >
                {isDeleting && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {isDeleting ? "Deleting..." : "Delete material"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
