"use client";

import { useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calculator,
  ClipboardList,
  Loader2,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import type { Unit } from "@/generated/prisma/enums";
import type { BoqItemDTO } from "@/lib/boq";
import { formatINR, roundCurrency } from "@/lib/cost";
import type { MaterialDTO } from "@/lib/materials";
import { dispatchNotificationsUpdated } from "@/lib/events";
import { QuickAdjustNumberInput } from "@/components/ui/QuickAdjustNumberInput";
import { ThemedSelect } from "@/components/ui/ThemedSelect";
import {
  BOQ_CATEGORIES,
  boqItemSchema,
  calculateExactBoqAmount,
  formatBoqQuantity,
  UNIT_LABELS,
  UNIT_OPTIONS,
} from "@/lib/validation/boq";

type FieldName =
  | "category"
  | "description"
  | "specification"
  | "unit"
  | "quantity"
  | "unitRate";

type FieldErrors = Partial<Record<FieldName, string>>;

interface BoqEditorProps {
  projectId: string;
  initialItems: BoqItemDTO[];
  initialSubtotal: number;
  materials?: MaterialDTO[];
  canEdit?: boolean;
}

const EMPTY_FORM = {
  materialId: "",
  category: "",
  description: "",
  specification: "",
  unit: "SQ_FT" as Unit,
  quantity: "",
  unitRate: "",
};

export function BoqEditor({
  projectId,
  initialItems,
  initialSubtotal,
  materials = [],
  canEdit = true,
}: BoqEditorProps) {
  const router = useRouter();
  const [items, setItems] = useState<BoqItemDTO[]>(initialItems);
  const [subtotal, setSubtotal] = useState<number>(initialSubtotal);
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  // Add / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BoqItemDTO | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Delete modal state
  const [deletingItem, setDeletingItem] = useState<BoqItemDTO | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const uniqueCategories = useMemo(() => {
    const set = new Set<string>();
    for (const item of items) set.add(item.category);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const filteredItems = useMemo(() => {
    if (categoryFilter === "ALL") return items;
    return items.filter((item) => item.category === categoryFilter);
  }, [items, categoryFilter]);

  const filteredSubtotal = useMemo(
    () =>
      roundCurrency(filteredItems.reduce((sum, item) => sum + item.amount, 0)),
    [filteredItems]
  );

  // Live preview of amount = quantity * unit rate
  const previewAmount = useMemo(() => {
    if (form.quantity.trim() === "" || form.unitRate.trim() === "") return null;
    const q = Number(form.quantity);
    const r = Number(form.unitRate);
    if (!Number.isFinite(q) || !Number.isFinite(r) || q < 0 || r < 0) {
      return null;
    }
    return calculateExactBoqAmount(q, r)?.value ?? null;
  }, [form.quantity, form.unitRate]);

  function openAddModal() {
    setEditingItem(null);
    setForm(EMPTY_FORM);
    setFieldErrors({});
    setFormError(null);
    setEditorOpen(true);
  }

  function openEditModal(item: BoqItemDTO) {
    setEditingItem(item);
    setForm({
      materialId: item.materialId ?? "",
      category: item.category,
      description: item.description,
      specification: item.specification ?? "",
      unit: item.unit,
      quantity: String(item.quantity),
      unitRate: String(item.unitRate),
    });
    setFieldErrors({});
    setFormError(null);
    setEditorOpen(true);
  }

  function handleSelectMaterial(selectedId: string) {
    if (!selectedId) {
      updateField("materialId", "");
      return;
    }
    const mat = materials.find((m) => m.id === selectedId);
    if (!mat) return;

    setForm((prev) => ({
      ...prev,
      materialId: mat.id,
      category: prev.category.trim() ? prev.category : mat.category,
      description: prev.description.trim() ? prev.description : mat.name,
      unit: mat.unit,
      unitRate: mat.latestRate !== null ? String(mat.latestRate) : prev.unitRate,
    }));
    setFieldErrors((prev) => ({
      ...prev,
      unit: undefined,
      unitRate: undefined,
      category: undefined,
      description: undefined,
    }));
  }

  function closeEditor() {
    if (isSaving) return;
    setEditorOpen(false);
    setEditingItem(null);
    setFieldErrors({});
    setFormError(null);
  }

  function updateField<K extends keyof typeof EMPTY_FORM>(
    key: K,
    value: (typeof EMPTY_FORM)[K]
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

    const parsed = boqItemSchema.safeParse({
      materialId: form.materialId || null,
      category: form.category,
      description: form.description,
      specification: form.specification,
      unit: form.unit,
      quantity: form.quantity,
      unitRate: form.unitRate,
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
      const isEdit = Boolean(editingItem);
      const url = isEdit
        ? `/api/projects/${projectId}/boq/${editingItem!.id}`
        : `/api/projects/${projectId}/boq`;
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
            category: data.fieldErrors.category?.[0],
            description: data.fieldErrors.description?.[0],
            specification: data.fieldErrors.specification?.[0],
            unit: data.fieldErrors.unit?.[0],
            quantity: data.fieldErrors.quantity?.[0],
            unitRate: data.fieldErrors.unitRate?.[0],
          });
        }
        setFormError(
          data?.error ??
            `Unable to ${isEdit ? "update" : "add"} BOQ item right now.`
        );
        return;
      }

      if (isEdit && data?.item) {
        setItems((prev) =>
          prev.map((item) => (item.id === data.item.id ? data.item : item))
        );
      } else if (data?.item) {
        setItems((prev) => [...prev, data.item]);
      }

      if (typeof data?.subtotal === "number") {
        setSubtotal(data.subtotal);
      }

      setEditorOpen(false);
      setEditingItem(null);
      dispatchNotificationsUpdated();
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
    if (!deletingItem) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/boq/${deletingItem.id}`,
        { method: "DELETE" }
      );
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setDeleteError(data?.error ?? "Unable to delete this BOQ item.");
        return;
      }

      const nextItems = items.filter((i) => i.id !== deletingItem.id);
      setItems(nextItems);
      setSubtotal(
        typeof data?.subtotal === "number"
          ? data.subtotal
          : roundCurrency(nextItems.reduce((s, i) => s + i.amount, 0))
      );
      if (
        categoryFilter !== "ALL" &&
        !nextItems.some((i) => i.category === categoryFilter)
      ) {
        setCategoryFilter("ALL");
      }

      setDeletingItem(null);
      dispatchNotificationsUpdated();
      router.refresh();
    } catch {
      setDeleteError("Network error while deleting item. Please try again.");
    } finally {
      setIsDeleting(false);
    }
  }

  function inputClass(field: FieldName) {
    return `block w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 transition focus:outline-none focus:ring-2 ${
      fieldErrors[field]
        ? "border-red-400 focus:border-red-500 focus:ring-red-100"
        : "border-slate-300 focus:border-amber-500 focus:ring-amber-100"
    }`;
  }

  return (
    <section
      aria-label="Bill of Quantities"
      className="rounded-2xl border border-slate-200 bg-white shadow-xs"
    >
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-semibold text-slate-900">
              Bill of Quantities (BOQ)
            </h2>
            <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {items.length} {items.length === 1 ? "item" : "items"}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Amounts are calculated automatically as quantity &times; unit rate
            and verified on the server.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {uniqueCategories.length > 1 && (
            <div className="w-48">
              <ThemedSelect
                ariaLabel="Filter BOQ items by category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                size="sm"
                options={[
                  { value: "ALL", label: "All categories" },
                  ...uniqueCategories.map((cat) => ({ value: cat, label: cat })),
                ]}
              />
            </div>
          )}
          {canEdit && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2"
            >
              <Plus className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Add BOQ Item
            </button>
          )}
        </div>
      </div>

      {/* Empty state */}
      {items.length === 0 ? (
        <div className="px-6 py-14 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
            <ClipboardList className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-4 text-base font-semibold text-slate-900">
            No BOQ items added yet
          </h3>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600">
            {canEdit
              ? "Add construction work items with unit, quantity, and rate to calculate the project subtotal and total cost estimate."
              : "No BOQ items have been added to this project yet."}
          </p>
          {canEdit && (
            <button
              type="button"
              onClick={openAddModal}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800"
            >
              <Plus className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Add first BOQ item
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="w-12 px-5 py-3.5">#</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">Description &amp; Specification</th>
                  <th className="px-4 py-3.5">Unit</th>
                  <th className="px-4 py-3.5 text-right">Quantity</th>
                  <th className="px-4 py-3.5 text-right">Unit Rate</th>
                  <th className="px-4 py-3.5 text-right">Amount</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {filteredItems.map((item, idx) => (
                  <tr
                    key={item.id}
                    className="align-top transition hover:bg-slate-50/70"
                  >
                    <td className="px-5 py-4 text-slate-400 tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="px-4 py-4">
                      <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700 whitespace-nowrap">
                        {item.category}
                      </span>
                    </td>
                    <td className="px-4 py-4">
                      <p className="font-medium text-slate-900">
                        {item.description}
                      </p>
                      {item.specification && (
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-slate-500">
                          {item.specification}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-4 whitespace-nowrap text-slate-700">
                      {UNIT_LABELS[item.unit]}
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap text-slate-700 tabular-nums">
                      {formatBoqQuantity(item.quantity)}
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap text-slate-700 tabular-nums">
                      {formatINR(item.unitRate)}
                    </td>
                    <td className="px-4 py-4 text-right whitespace-nowrap font-semibold text-slate-900 tabular-nums">
                      {formatINR(item.amount)}
                    </td>
                    <td className="px-5 py-4">
                      {canEdit && (
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title={`Edit ${item.description}`}
                            aria-label={`Edit ${item.description}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-amber-50 hover:text-amber-700 focus:outline-none focus:ring-2 focus:ring-amber-200"
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDeleteError(null);
                              setDeletingItem(item);
                            }}
                            title={`Delete ${item.description}`}
                            aria-label={`Delete ${item.description}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600 focus:outline-none focus:ring-2 focus:ring-red-200"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-slate-200 bg-slate-50">
                {categoryFilter !== "ALL" && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-4 py-2.5 text-right text-xs font-medium uppercase tracking-wider text-slate-500"
                    >
                      Filtered Subtotal ({categoryFilter})
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-700 tabular-nums">
                      {formatINR(filteredSubtotal)}
                    </td>
                    <td />
                  </tr>
                )}
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-4 text-right text-sm font-semibold text-slate-800"
                  >
                    BOQ Subtotal
                  </td>
                  <td className="px-4 py-4 text-right text-base font-bold text-slate-900 tabular-nums">
                    {formatINR(subtotal)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Mobile card list */}
          <div className="divide-y divide-slate-100 md:hidden">
            {filteredItems.map((item, idx) => (
              <div key={item.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-slate-400">
                        #{idx + 1}
                      </span>
                      <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                        {item.category}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-semibold text-slate-900">
                      {item.description}
                    </p>
                    {item.specification && (
                      <p className="mt-0.5 whitespace-pre-wrap text-xs text-slate-500">
                        {item.specification}
                      </p>
                    )}
                  </div>
                </div>

                <dl className="grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs">
                  <div>
                    <dt className="text-slate-500">Unit</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900">
                      {UNIT_LABELS[item.unit]}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Qty</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {formatBoqQuantity(item.quantity)}
                    </dd>
                  </div>
                  <div className="text-right">
                    <dt className="text-slate-500">Rate</dt>
                    <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {formatINR(item.unitRate)}
                    </dd>
                  </div>
                </dl>

                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-[11px] uppercase tracking-wider text-slate-500">
                      Amount
                    </span>
                    <p className="text-base font-bold text-slate-900 tabular-nums">
                      {formatINR(item.amount)}
                    </p>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDeleteError(null);
                          setDeletingItem(item);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}

            <div className="space-y-1.5 bg-slate-50 p-4">
              {categoryFilter !== "ALL" && (
                <div className="flex items-center justify-between text-xs text-slate-600">
                  <span>Filtered Subtotal ({categoryFilter})</span>
                  <span className="font-semibold tabular-nums">
                    {formatINR(filteredSubtotal)}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-slate-800">
                  BOQ Subtotal
                </span>
                <span className="text-lg font-bold text-slate-900 tabular-nums">
                  {formatINR(subtotal)}
                </span>
              </div>
            </div>
          </div>
        </>
      )}

      {/* Add / Edit BOQ Item Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="boq-editor-modal-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={closeEditor}
          />
          <div className="relative z-10 max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-7">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3
                  id="boq-editor-modal-title"
                  className="text-lg font-semibold text-slate-900"
                >
                  {editingItem ? "Edit BOQ Item" : "Add BOQ Item"}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Amount is automatically computed as quantity &times; unit rate.
                </p>
              </div>
              <button
                type="button"
                disabled={isSaving}
                onClick={closeEditor}
                aria-label="Close dialog"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleSave} noValidate className="mt-5 space-y-4">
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

              {materials.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <label
                    htmlFor="boq-material-select"
                    className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-600"
                  >
                    Fill from Material Catalogue{" "}
                    <span className="font-normal normal-case text-slate-500">
                      (optional)
                    </span>
                  </label>
                  <ThemedSelect
                    id="boq-material-select"
                    value={form.materialId}
                    onChange={handleSelectMaterial}
                    placeholder="— Enter manually —"
                    size="sm"
                    options={[
                      { value: "", label: "— Enter manually —" },
                      ...materials.map((mat) => ({
                        value: mat.id,
                        label: `${mat.name} — ${
                          mat.latestRate !== null
                            ? `${formatINR(mat.latestRate)} / ${UNIT_LABELS[mat.unit]}`
                            : UNIT_LABELS[mat.unit]
                        }`,
                        hint: mat.latestLocation ?? undefined,
                      })),
                    ]}
                  />
                  <p className="mt-1.5 text-[11px] text-slate-500">
                    The selected rate is saved as a snapshot. Future catalogue
                    updates will not change this BOQ item.
                  </p>
                </div>
              )}

              <div>
                <label
                  htmlFor="boq-category"
                  className="mb-1.5 block text-sm font-medium text-slate-800"
                >
                  Category <span className="text-red-500">*</span>
                </label>
                <input
                  id="boq-category"
                  list="boq-category-options"
                  type="text"
                  required
                  value={form.category}
                  onChange={(e) => updateField("category", e.target.value)}
                  placeholder="Flooring, Painting, Concrete / RCC..."
                  aria-invalid={Boolean(fieldErrors.category)}
                  className={inputClass("category")}
                />
                <datalist id="boq-category-options">
                  {BOQ_CATEGORIES.map((cat) => (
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
                  htmlFor="boq-description"
                  className="mb-1.5 block text-sm font-medium text-slate-800"
                >
                  Description <span className="text-red-500">*</span>
                </label>
                <input
                  id="boq-description"
                  type="text"
                  required
                  value={form.description}
                  onChange={(e) => updateField("description", e.target.value)}
                  placeholder="Vitrified tile flooring"
                  aria-invalid={Boolean(fieldErrors.description)}
                  className={inputClass("description")}
                />
                {fieldErrors.description && (
                  <p className="mt-1 text-xs text-red-600">
                    {fieldErrors.description}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="boq-specification"
                  className="mb-1.5 block text-sm font-medium text-slate-800"
                >
                  Specification / Remarks{" "}
                  <span className="font-normal text-slate-500">(optional)</span>
                </label>
                <textarea
                  id="boq-specification"
                  rows={2}
                  value={form.specification}
                  onChange={(e) => updateField("specification", e.target.value)}
                  placeholder="Brand, grade, mix ratio, or work remarks..."
                  aria-invalid={Boolean(fieldErrors.specification)}
                  className={`${inputClass("specification")} resize-y`}
                />
                {fieldErrors.specification && (
                  <p className="mt-1 text-xs text-red-600">
                    {fieldErrors.specification}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="boq-unit"
                    className="mb-1.5 block text-sm font-medium text-slate-800"
                  >
                    Unit <span className="text-red-500">*</span>
                  </label>
                  <ThemedSelect
                    id="boq-unit"
                    value={form.unit}
                    onChange={(val) => updateField("unit", val as Unit)}
                    invalid={Boolean(fieldErrors.unit)}
                    options={UNIT_OPTIONS.map((option) => ({
                      value: option.value,
                      label: option.label,
                    }))}
                  />
                  {fieldErrors.unit && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.unit}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="boq-quantity"
                    className="mb-1.5 block text-sm font-medium text-slate-800"
                  >
                    Quantity <span className="text-red-500">*</span>
                  </label>
                  <QuickAdjustNumberInput
                    id="boq-quantity"
                    ariaLabel="BOQ quantity"
                    value={form.quantity}
                    onChange={(val) => updateField("quantity", val)}
                    steps={[1, 10, 50, 100]}
                    decimals={3}
                    min={0}
                    max={99_999_999_999.999}
                    step="0.001"
                    inputMode="decimal"
                    required
                    placeholder="1500"
                    invalid={Boolean(fieldErrors.quantity)}
                  />
                  {fieldErrors.quantity && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.quantity}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="boq-unit-rate"
                    className="mb-1.5 block text-sm font-medium text-slate-800"
                  >
                    Unit Rate (₹) <span className="text-red-500">*</span>
                  </label>
                  <QuickAdjustNumberInput
                    id="boq-unit-rate"
                    ariaLabel="BOQ unit rate"
                    value={form.unitRate}
                    onChange={(val) => updateField("unitRate", val)}
                    steps={[1, 10, 50, 100]}
                    decimals={2}
                    min={0}
                    max={999_999_999_999.99}
                    step="0.01"
                    inputMode="decimal"
                    required
                    placeholder="85.00"
                    invalid={Boolean(fieldErrors.unitRate)}
                  />
                  {fieldErrors.unitRate && (
                    <p className="mt-1 text-xs text-red-600">
                      {fieldErrors.unitRate}
                    </p>
                  )}
                </div>
              </div>

              {/* Live calculated amount */}
              <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-medium text-amber-900">
                  <Calculator className="h-4 w-4 text-amber-700" aria-hidden="true" />
                  <span>Calculated Amount</span>
                </div>
                <span className="text-lg font-bold text-slate-900 tabular-nums">
                  {previewAmount !== null ? formatINR(previewAmount) : "₹0.00"}
                </span>
              </div>

              <div className="flex flex-col-reverse gap-2.5 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  disabled={isSaving}
                  onClick={closeEditor}
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {isSaving ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="h-4 w-4" aria-hidden="true" />
                  )}
                  {isSaving
                    ? editingItem
                      ? "Saving..."
                      : "Adding..."
                    : editingItem
                      ? "Save changes"
                      : "Add item"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deletingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="boq-delete-modal-title"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => {
              if (!isDeleting) setDeletingItem(null);
            }}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <Trash2 className="h-5 w-5" aria-hidden="true" />
              </div>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeletingItem(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-50"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <h3
              id="boq-delete-modal-title"
              className="mt-4 text-lg font-semibold text-slate-900"
            >
              Delete BOQ item?
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Remove{" "}
              <span className="font-semibold text-slate-900">
                {deletingItem.description}
              </span>{" "}
              ({formatINR(deletingItem.amount)}) from this project? The BOQ
              subtotal and cost estimate will update immediately.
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
                onClick={() => setDeletingItem(null)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isDeleting && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {isDeleting ? "Deleting..." : "Delete item"}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
