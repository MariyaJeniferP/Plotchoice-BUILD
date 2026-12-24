"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Building2,
  ClipboardList,
  Eye,
  FolderPlus,
  Layers,
  MapPin,
  Pencil,
  Ruler,
  Search,
} from "lucide-react";
import { DeleteProjectButton } from "@/components/projects/DeleteProjectButton";
import { EstimateStatusBadge } from "@/components/estimate/EstimateApprovalCard";
import { ThemedSelect } from "@/components/ui/ThemedSelect";
import { formatArea, formatINR } from "@/lib/cost";
import { dispatchNotificationsUpdated } from "@/lib/events";
import type { ProjectSummary } from "@/lib/projects";

interface EstimatorOption {
  id: string;
  name: string;
  email: string;
}

interface ProjectsTableProps {
  projects: ProjectSummary[];
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  isAdmin?: boolean;
  estimators?: EstimatorOption[];
}

export function ProjectsTable({
  projects,
  canCreate = true,
  canEdit = true,
  canDelete = true,
  isAdmin = false,
  estimators = [],
}: ProjectsTableProps) {
  const router = useRouter();
  const [assignmentOverrides, setAssignmentOverrides] = useState<
    Record<string, { userId?: string; ownerName?: string; ownerEmail?: string }>
  >({});
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [assignError, setAssignError] = useState<string | null>(null);
  const [assignSuccess, setAssignSuccess] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");

  const rows = useMemo(
    () =>
      projects.map((project) => {
        const override = assignmentOverrides[project.id];
        return override ? { ...project, ...override } : project;
      }),
    [projects, assignmentOverrides]
  );

  const buildingTypes = useMemo(() => {
    const set = new Set<string>();
    for (const p of rows) set.add(p.buildingType);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [rows]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((p) => {
      if (typeFilter !== "ALL" && p.buildingType !== typeFilter) return false;
      if (!q) return true;
      return (
        p.projectName.toLowerCase().includes(q) ||
        p.customerName.toLowerCase().includes(q) ||
        p.location.toLowerCase().includes(q) ||
        p.buildingType.toLowerCase().includes(q) ||
        (p.ownerName ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, query, typeFilter]);

  async function handleAssign(projectId: string, estimatorId: string) {
    if (!estimatorId) return;
    setAssignError(null);
    setAssignSuccess(null);
    setAssigningId(projectId);
    try {
      const res = await fetch(`/api/projects/${projectId}/assign`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ estimatorId }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setAssignError(data?.error ?? "Unable to reassign project.");
        return;
      }
      if (data?.project) {
        setAssignmentOverrides((prev) => ({
          ...prev,
          [projectId]: {
            userId: data.project.userId,
            ownerName: data.project.ownerName,
            ownerEmail: data.project.ownerEmail,
          },
        }));
        setAssignSuccess(
          `Assigned project to ${data.project.ownerName ?? "selected estimator"}.`
        );
        dispatchNotificationsUpdated();
        router.refresh();
      }
    } catch {
      setAssignError("Network error while reassigning project.");
    } finally {
      setAssigningId(null);
    }
  }

  if (projects.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
          <Building2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="mt-4 text-lg font-semibold text-slate-900">
          No projects yet
        </h2>
        <p className="mx-auto mt-1.5 max-w-sm text-sm text-slate-600">
          {canCreate
            ? "Create your first building project to start organizing BOQ items and estimating construction costs."
            : "Approved projects assigned to your account will appear here."}
        </p>
        {canCreate && (
          <Link
            href="/projects/new"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-slate-950 shadow-xs transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-400 focus:ring-offset-2"
          >
            <FolderPlus className="h-4 w-4" aria-hidden="true" />
            Create your first project
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Search & Filter Toolbar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by project, customer, location, or type..."
            aria-label="Search projects"
            className="block w-full rounded-lg border border-slate-300 bg-white py-2 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
          />
        </div>

        <div className="flex items-center gap-3">
          {buildingTypes.length > 1 && (
            <div className="w-44">
              <ThemedSelect
                ariaLabel="Filter by building type"
                value={typeFilter}
                onChange={setTypeFilter}
                size="sm"
                options={[
                  { value: "ALL", label: "All types" },
                  ...buildingTypes.map((type) => ({
                    value: type,
                    label: type,
                  })),
                ]}
              />
            </div>
          )}
          <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600 tabular-nums">
            {filtered.length} of {rows.length}
          </span>
        </div>
      </div>

      {assignError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{assignError}</span>
        </div>
      )}

      {assignSuccess && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800"
        >
          {assignSuccess}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-12 text-center shadow-xs">
          <p className="text-sm font-semibold text-slate-900">
            No matching projects found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try clearing your search or selecting a different building type.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs md:block">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-950 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                  <tr>
                    <th className="rounded-tl-2xl px-5 py-3.5">Project &amp; Customer</th>
                    <th className="px-4 py-3.5">Location</th>
                    <th className="px-4 py-3.5">Type</th>
                    {isAdmin && (
                      <th className="px-4 py-3.5">Assigned Estimator</th>
                    )}
                    <th className="px-4 py-3.5 text-right">Area</th>
                    <th className="px-4 py-3.5 text-center">Floors</th>
                    <th className="px-4 py-3.5 text-center">Status</th>
                    <th className="px-4 py-3.5 text-right">Estimated Cost</th>
                    <th className="rounded-tr-2xl px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filtered.map((project) => {
                    const hasBoq = project.boqItemCount > 0;
                    return (
                      <tr
                        key={project.id}
                        className="transition hover:bg-amber-50/35"
                      >
                        <td className="px-5 py-4">
                          <Link
                            href={`/projects/${project.id}`}
                            className="font-semibold text-slate-900 transition hover:text-amber-700"
                          >
                            {project.projectName}
                          </Link>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {project.customerName}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin
                              className="h-3.5 w-3.5 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                            {project.location}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                            {project.buildingType}
                          </span>
                        </td>
                        {isAdmin && (
                          <td className="px-4 py-4">
                            {estimators.length === 0 ? (
                              <span className="text-xs text-slate-500">
                                {project.ownerName ?? "Unassigned"}
                              </span>
                            ) : (
                              <div className="w-44">
                                <ThemedSelect
                                  ariaLabel={`Assigned Estimator for ${project.projectName}`}
                                  value={project.userId ?? ""}
                                  onChange={(val) =>
                                    handleAssign(project.id, val)
                                  }
                                  disabled={assigningId === project.id}
                                  placeholder={project.ownerName ?? "Select Estimator"}
                                  size="sm"
                                  options={estimators.map((est) => ({
                                    value: est.id,
                                    label: est.name,
                                    hint: est.email,
                                  }))}
                                />
                              </div>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-4 text-right text-slate-700 tabular-nums whitespace-nowrap">
                          {formatArea(project.builtUpArea)}
                        </td>
                        <td className="px-4 py-4 text-center text-slate-700 tabular-nums">
                          {project.floors}
                        </td>
                        <td className="px-4 py-4 text-center">
                          <div className="flex flex-col items-center gap-1">
                            {project.estimateApproval && (
                              <EstimateStatusBadge
                                status={project.estimateApproval.status}
                              />
                            )}
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                                hasBoq
                                  ? "text-emerald-700"
                                  : "text-amber-700"
                              }`}
                            >
                              <ClipboardList
                                className="h-3 w-3"
                                aria-hidden="true"
                              />
                              {hasBoq
                                ? `${project.boqItemCount} ${project.boqItemCount === 1 ? "item" : "items"}`
                                : "No BOQ"}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                          {formatINR(project.estimate.grandTotal)}
                        </td>
                        <td className="px-5 py-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/projects/${project.id}`}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                            >
                              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              View
                            </Link>
                            {canEdit && (
                              <Link
                                href={`/projects/${project.id}/edit`}
                                title={`Edit ${project.projectName}`}
                                aria-label={`Edit ${project.projectName}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-slate-500 transition hover:border-amber-200 hover:bg-amber-50 hover:text-amber-700"
                              >
                                <Pencil className="h-4 w-4" aria-hidden="true" />
                              </Link>
                            )}
                            {canDelete && (
                              <DeleteProjectButton
                                projectId={project.id}
                                projectName={project.projectName}
                                variant="icon"
                              />
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-4 md:hidden">
            {filtered.map((project) => {
              const hasBoq = project.boqItemCount > 0;
              return (
                <article
                  key={project.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/projects/${project.id}`}
                        className="text-base font-semibold text-slate-900 hover:text-amber-700"
                      >
                        {project.projectName}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {project.customerName}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700">
                      {project.buildingType}
                    </span>
                  </div>

                  <p className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin
                      className="h-3.5 w-3.5 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    {project.location}
                  </p>

                  {isAdmin && estimators.length > 0 && (
                    <div className="mt-3">
                      <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                        Assigned Estimator
                      </p>
                      <ThemedSelect
                        ariaLabel={`Assigned Estimator for ${project.projectName}`}
                        value={project.userId ?? ""}
                        onChange={(val) => handleAssign(project.id, val)}
                        disabled={assigningId === project.id}
                        placeholder={project.ownerName ?? "Select Estimator"}
                        size="sm"
                        options={estimators.map((est) => ({
                          value: est.id,
                          label: est.name,
                          hint: est.email,
                        }))}
                      />
                    </div>
                  )}

                  <dl className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl border border-slate-100 bg-slate-50/90 p-3 text-xs">
                    <div>
                      <dt className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-500">
                        <Ruler className="h-3 w-3" aria-hidden="true" />
                        Area
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                        {formatArea(project.builtUpArea)}
                      </dd>
                    </div>
                    <div>
                      <dt className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-500">
                        <Layers className="h-3 w-3" aria-hidden="true" />
                        Floors
                      </dt>
                      <dd className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                        {project.floors}
                      </dd>
                    </div>
                    <div className="text-right">
                      <dt className="text-[10px] uppercase tracking-wider text-slate-500">
                        Est. Cost
                      </dt>
                      <dd className="mt-0.5 font-bold text-slate-900 tabular-nums">
                        {formatINR(project.estimate.grandTotal)}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {project.estimateApproval && (
                        <EstimateStatusBadge
                          status={project.estimateApproval.status}
                        />
                      )}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          hasBoq ? "text-emerald-700" : "text-amber-800"
                        }`}
                      >
                        {hasBoq
                          ? `${project.boqItemCount} BOQ ${project.boqItemCount === 1 ? "item" : "items"}`
                          : "No BOQ"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/projects/${project.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        View
                      </Link>
                      {canEdit && (
                        <Link
                          href={`/projects/${project.id}/edit`}
                          className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </Link>
                      )}
                      {canDelete && (
                        <DeleteProjectButton
                          projectId={project.id}
                          projectName={project.projectName}
                          variant="icon"
                        />
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
