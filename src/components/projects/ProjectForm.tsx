"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertCircle, Loader2, Save } from "lucide-react";
import { BUILDING_TYPES, projectSchema } from "@/lib/validation/project";
import { dispatchNotificationsUpdated } from "@/lib/events";
import { QuickAdjustNumberInput } from "@/components/ui/QuickAdjustNumberInput";
import { ThemedSelect } from "@/components/ui/ThemedSelect";

type FieldName =
  | "projectName"
  | "customerName"
  | "location"
  | "buildingType"
  | "builtUpArea"
  | "floors"
  | "notes"
  | "assignedEstimatorId"
  | "assignedViewerId";

type FieldErrors = Partial<Record<FieldName, string>>;

interface UserOption {
  id: string;
  name: string;
  email: string;
}

interface ProjectFormProps {
  mode: "create" | "edit";
  projectId?: string;
  cancelHref: string;
  isAdmin?: boolean;
  estimators?: UserOption[];
  viewers?: UserOption[];
  initialValues?: {
    projectName: string;
    customerName: string;
    location: string;
    buildingType: string;
    builtUpArea: number;
    floors: number;
    notes: string | null;
    viewerId?: string | null;
  };
}

export function ProjectForm({
  mode,
  projectId,
  cancelHref,
  isAdmin = false,
  estimators = [],
  viewers = [],
  initialValues,
}: ProjectFormProps) {
  const router = useRouter();
  const [projectName, setProjectName] = useState(
    initialValues?.projectName ?? ""
  );
  const [customerName, setCustomerName] = useState(
    initialValues?.customerName ?? ""
  );
  const [location, setLocation] = useState(initialValues?.location ?? "");
  const [buildingType, setBuildingType] = useState(
    initialValues?.buildingType ?? ""
  );
  const [builtUpArea, setBuiltUpArea] = useState(
    initialValues ? String(initialValues.builtUpArea) : ""
  );
  const [floors, setFloors] = useState(
    initialValues ? String(initialValues.floors) : ""
  );
  const [notes, setNotes] = useState(initialValues?.notes ?? "");
  const [assignedEstimatorId, setAssignedEstimatorId] = useState("");
  const [assignedViewerId, setAssignedViewerId] = useState(
    initialValues?.viewerId ?? ""
  );
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const buildingTypeOptions = initialValues?.buildingType &&
    !BUILDING_TYPES.includes(
      initialValues.buildingType as (typeof BUILDING_TYPES)[number]
    )
    ? [initialValues.buildingType, ...BUILDING_TYPES]
    : [...BUILDING_TYPES];

  function clearError(field: FieldName) {
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    const parsed = projectSchema.safeParse({
      projectName,
      customerName,
      location,
      buildingType,
      builtUpArea,
      floors,
      notes,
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

    setIsSubmitting(true);
    try {
      const url =
        mode === "create" ? "/api/projects" : `/api/projects/${projectId}`;
      const method = mode === "create" ? "POST" : "PATCH";

      const payload: Record<string, unknown> = { ...parsed.data };
      if (isAdmin) {
        if (mode === "create" && assignedEstimatorId) {
          payload.assignedEstimatorId = assignedEstimatorId;
        }
        payload.assignedViewerId = assignedViewerId || null;
      }

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        if (data?.fieldErrors) {
          setFieldErrors({
            projectName: data.fieldErrors.projectName?.[0],
            customerName: data.fieldErrors.customerName?.[0],
            location: data.fieldErrors.location?.[0],
            buildingType: data.fieldErrors.buildingType?.[0],
            builtUpArea: data.fieldErrors.builtUpArea?.[0],
            floors: data.fieldErrors.floors?.[0],
            notes: data.fieldErrors.notes?.[0],
            assignedEstimatorId: data.fieldErrors.assignedEstimatorId?.[0],
            assignedViewerId: data.fieldErrors.assignedViewerId?.[0],
          });
        }
        setFormError(
          data?.error ??
            `Unable to ${mode === "create" ? "create" : "update"} project.`
        );
        return;
      }

      const targetId = data?.project?.id ?? projectId;
      dispatchNotificationsUpdated();
      router.push(targetId ? `/projects/${targetId}` : "/projects");
      router.refresh();
    } catch {
      setFormError(
        "Unable to reach the server. Please check your connection and try again."
      );
    } finally {
      setIsSubmitting(false);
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
    <form
      onSubmit={handleSubmit}
      noValidate
      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8"
    >
      {formError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div className="md:col-span-2">
          <label
            htmlFor="project-name"
            className="mb-1.5 block text-sm font-medium text-slate-800"
          >
            Project name <span className="text-red-500">*</span>
          </label>
          <input
            id="project-name"
            name="projectName"
            type="text"
            required
            value={projectName}
            onChange={(e) => {
              setProjectName(e.target.value);
              clearError("projectName");
            }}
            placeholder="Enter project name"
            aria-invalid={Boolean(fieldErrors.projectName)}
            className={inputClass("projectName")}
          />
          {fieldErrors.projectName && (
            <p className="mt-1.5 text-xs text-red-600">
              {fieldErrors.projectName}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="customer-name"
            className="mb-1.5 block text-sm font-medium text-slate-800"
          >
            Customer name <span className="text-red-500">*</span>
          </label>
          <input
            id="customer-name"
            name="customerName"
            type="text"
            required
            value={customerName}
            onChange={(e) => {
              setCustomerName(e.target.value);
              clearError("customerName");
            }}
            placeholder="Enter customer name"
            aria-invalid={Boolean(fieldErrors.customerName)}
            className={inputClass("customerName")}
          />
          {fieldErrors.customerName && (
            <p className="mt-1.5 text-xs text-red-600">
              {fieldErrors.customerName}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="location"
            className="mb-1.5 block text-sm font-medium text-slate-800"
          >
            Location <span className="text-red-500">*</span>
          </label>
          <input
            id="location"
            name="location"
            type="text"
            required
            value={location}
            onChange={(e) => {
              setLocation(e.target.value);
              clearError("location");
            }}
            placeholder="City, State, Country"
            aria-invalid={Boolean(fieldErrors.location)}
            className={inputClass("location")}
          />
          {fieldErrors.location && (
            <p className="mt-1.5 text-xs text-red-600">{fieldErrors.location}</p>
          )}
        </div>

        <div>
          <label
            htmlFor="building-type"
            className="mb-1.5 block text-sm font-medium text-slate-800"
          >
            Building type <span className="text-red-500">*</span>
          </label>
          <ThemedSelect
            id="building-type"
            value={buildingType}
            onChange={(val) => {
              setBuildingType(val);
              clearError("buildingType");
            }}
            placeholder="Select building type"
            invalid={Boolean(fieldErrors.buildingType)}
            options={buildingTypeOptions.map((type) => ({
              value: type,
              label: type,
            }))}
          />
          {fieldErrors.buildingType && (
            <p className="mt-1.5 text-xs text-red-600">
              {fieldErrors.buildingType}
            </p>
          )}
        </div>

        {mode === "create" && isAdmin && (
          <div className="md:col-span-2">
            <label
              htmlFor="assigned-estimator"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Assigned Estimator
            </label>
            <ThemedSelect
              id="assigned-estimator"
              value={assignedEstimatorId}
              onChange={(val) => {
                setAssignedEstimatorId(val);
                clearError("assignedEstimatorId");
              }}
              placeholder="Assign to myself (Admin)"
              ariaLabel="Assign project to an Estimator"
              invalid={Boolean(fieldErrors.assignedEstimatorId)}
              options={[
                { value: "", label: "Assign to myself (Admin)" },
                ...estimators.map((est) => ({
                  value: est.id,
                  label: est.name,
                  hint: est.email,
                })),
              ]}
            />
            {fieldErrors.assignedEstimatorId && (
              <p className="mt-1.5 text-xs text-red-600">
                {fieldErrors.assignedEstimatorId}
              </p>
            )}
          </div>
        )}

        {isAdmin && (
          <div className="md:col-span-2">
            <label
              htmlFor="assigned-viewer"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Assigned Client (Viewer)
            </label>
            <ThemedSelect
              id="assigned-viewer"
              value={assignedViewerId}
              onChange={(val) => {
                setAssignedViewerId(val);
                clearError("assignedViewerId");
              }}
              placeholder="No client assigned"
              ariaLabel="Assign project to a Client (Viewer)"
              invalid={Boolean(fieldErrors.assignedViewerId)}
              options={[
                { value: "", label: "No client assigned" },
                ...viewers.map((viewer) => ({
                  value: viewer.id,
                  label: viewer.name,
                  hint: viewer.email,
                })),
              ]}
            />
            {fieldErrors.assignedViewerId && (
              <p className="mt-1.5 text-xs text-red-600">
                {fieldErrors.assignedViewerId}
              </p>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:col-span-2">
          <div>
            <label
              htmlFor="built-up-area"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Built-up area (sq.ft) <span className="text-red-500">*</span>
            </label>
            <QuickAdjustNumberInput
              id="built-up-area"
              name="builtUpArea"
              ariaLabel="built-up area"
              value={builtUpArea}
              onChange={(val) => {
                setBuiltUpArea(val);
                clearError("builtUpArea");
              }}
              steps={[1, 10, 50, 100]}
              decimals={2}
              min={0.01}
              max={9_999_999_999.99}
              step="0.01"
              inputMode="decimal"
              required
              placeholder="1500.25"
              invalid={Boolean(fieldErrors.builtUpArea)}
              ariaDescribedBy={
                fieldErrors.builtUpArea
                  ? "built-up-area-error"
                  : "built-up-area-hint"
              }
            />
            {fieldErrors.builtUpArea ? (
              <p id="built-up-area-error" className="mt-1.5 text-xs text-red-600">
                {fieldErrors.builtUpArea}
              </p>
            ) : (
              <p
                id="built-up-area-hint"
                className="mt-1 text-[11px] text-slate-500"
              >
                Direct decimals supported (e.g. 1500.25)
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="floors"
              className="mb-1.5 block text-sm font-medium text-slate-800"
            >
              Number of floors <span className="text-red-500">*</span>
            </label>
            <QuickAdjustNumberInput
              id="floors"
              name="floors"
              ariaLabel="number of floors"
              value={floors}
              onChange={(val) => {
                setFloors(val);
                clearError("floors");
              }}
              steps={[1, 2, 5, 10]}
              decimals={0}
              min={1}
              max={200}
              step="1"
              inputMode="numeric"
              required
              placeholder="Enter floors"
              invalid={Boolean(fieldErrors.floors)}
            />
            {fieldErrors.floors && (
              <p className="mt-1.5 text-xs text-red-600">{fieldErrors.floors}</p>
            )}
          </div>
        </div>

        <div className="md:col-span-2">
          <label
            htmlFor="notes"
            className="mb-1.5 block text-sm font-medium text-slate-800"
          >
            Notes <span className="font-normal text-slate-500">(optional)</span>
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={4}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              clearError("notes");
            }}
            placeholder="Scope summary, site conditions, client preferences, or special specifications..."
            aria-invalid={Boolean(fieldErrors.notes)}
            className={`${inputClass("notes")} resize-y`}
          />
          {fieldErrors.notes && (
            <p className="mt-1.5 text-xs text-red-600">{fieldErrors.notes}</p>
          )}
        </div>
      </div>

      <div className="mt-7 flex flex-col-reverse gap-3 border-t border-slate-100 pt-6 sm:flex-row sm:justify-end">
        <Link
          href={cancelHref}
          className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-slate-300"
        >
          Cancel
        </Link>
        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <Save className="h-4 w-4" aria-hidden="true" />
          )}
          {isSubmitting
            ? mode === "create"
              ? "Creating project..."
              : "Saving changes..."
            : mode === "create"
              ? "Create project"
              : "Save changes"}
        </button>
      </div>
    </form>
  );
}
