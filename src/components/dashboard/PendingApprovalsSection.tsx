"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  Loader2,
  X,
  XCircle,
} from "lucide-react";
import { formatINR } from "@/lib/cost";
import { dispatchNotificationsUpdated } from "@/lib/events";
import type { ProjectSummary } from "@/lib/projects";

interface PendingApprovalsSectionProps {
  initialProjects: ProjectSummary[];
}

function formatDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function PendingApprovalsSection({
  initialProjects,
}: PendingApprovalsSectionProps) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[]>(initialProjects);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Reject modal state
  const [rejectTarget, setRejectTarget] = useState<ProjectSummary | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [rejectError, setRejectError] = useState<string | null>(null);

  async function handleApprove(project: ProjectSummary) {
    setError(null);
    setSuccess(null);
    setBusyId(project.id);
    try {
      const res = await fetch(`/api/projects/${project.id}/estimate/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? "Unable to approve estimate.");
        return;
      }
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      setSuccess(`Approved estimate for ${project.projectName}.`);
      dispatchNotificationsUpdated();
      router.refresh();
    } catch {
      setError("Network error while approving estimate.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmReject() {
    if (!rejectTarget) return;
    const trimmed = rejectReason.trim();
    if (trimmed.length < 3) {
      setRejectError("Rejection reason must be at least 3 characters.");
      return;
    }

    setRejectError(null);
    setError(null);
    setSuccess(null);
    setBusyId(rejectTarget.id);
    try {
      const res = await fetch(
        `/api/projects/${rejectTarget.id}/estimate/reject`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reviewNote: trimmed }),
        }
      );
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setRejectError(data?.error ?? "Unable to reject estimate.");
        return;
      }
      setProjects((prev) => prev.filter((p) => p.id !== rejectTarget.id));
      setSuccess(`Rejected estimate for ${rejectTarget.projectName}.`);
      setRejectTarget(null);
      setRejectReason("");
      dispatchNotificationsUpdated();
      router.refresh();
    } catch {
      setRejectError("Network error while rejecting estimate.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section
      id="pending-approvals"
      aria-label="Pending estimate approvals"
      className="scroll-mt-20 rounded-2xl border border-amber-300/70 bg-white shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-t-2xl border-b border-slate-800 bg-slate-950 px-5 py-4 text-white">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-400 ring-1 ring-inset ring-amber-500/35">
            <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-[15px] font-semibold text-white">
              Pending Approvals
            </h2>
            <p className="text-xs text-slate-400">
              Submitted estimates awaiting Admin review
            </p>
          </div>
        </div>
        <span className="rounded-full border border-amber-500/35 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300 tabular-nums">
          {projects.length} pending
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mx-5 mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div
          role="status"
          className="mx-5 mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-800"
        >
          {success}
        </div>
      )}

      {projects.length === 0 ? (
        <div className="px-6 py-8 text-center">
          <p className="text-sm font-medium text-slate-700">
            No estimates pending approval right now.
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Estimates submitted by Estimators will appear here automatically.
          </p>
        </div>
      ) : (
        <>
          <div className="hidden overflow-x-auto lg:block">
            <table className="min-w-full divide-y divide-slate-100 text-left text-xs">
              <thead className="bg-slate-50/90 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-3">Project</th>
                  <th className="px-3 py-3">Estimator</th>
                  <th className="px-3 py-3 text-center">BOQ</th>
                  <th className="px-3 py-3 text-right">Subtotal</th>
                  <th className="px-3 py-3 text-right">Overhead</th>
                  <th className="px-3 py-3 text-right">Profit</th>
                  <th className="px-3 py-3 text-right">Tax</th>
                  <th className="px-3 py-3 text-right">Grand Total</th>
                  <th className="px-3 py-3">Submitted</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {projects.map((p) => {
                  const isBusy = busyId === p.id;
                  return (
                    <tr key={p.id} className="transition hover:bg-amber-50/35">
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/projects/${p.id}`}
                          className="font-semibold text-slate-900 hover:text-amber-700"
                        >
                          {p.projectName}
                        </Link>
                      </td>
                      <td className="px-3 py-3.5 text-slate-700">
                        {p.ownerName ?? "—"}
                      </td>
                      <td className="px-3 py-3.5 text-center font-medium text-slate-700 tabular-nums">
                        {p.boqItemCount}
                      </td>
                      <td className="px-3 py-3.5 text-right text-slate-700 tabular-nums whitespace-nowrap">
                        {formatINR(p.estimate.subtotal)}
                      </td>
                      <td className="px-3 py-3.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                        {formatINR(p.estimate.overheadAmount)}
                      </td>
                      <td className="px-3 py-3.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                        {formatINR(p.estimate.profitAmount)}
                      </td>
                      <td className="px-3 py-3.5 text-right text-slate-600 tabular-nums whitespace-nowrap">
                        {formatINR(p.estimate.taxAmount)}
                      </td>
                      <td className="px-3 py-3.5 text-right font-bold text-slate-950 tabular-nums whitespace-nowrap">
                        {formatINR(p.estimate.grandTotal)}
                      </td>
                      <td className="px-3 py-3.5 text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDate(p.estimateApproval?.submittedAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/projects/${p.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50"
                          >
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                            Review
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleApprove(p)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setRejectError(null);
                              setRejectReason("");
                              setRejectTarget(p);
                            }}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-60"
                          >
                            <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            Reject
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="divide-y divide-slate-100 lg:hidden">
            {projects.map((p) => {
              const isBusy = busyId === p.id;
              return (
                <div key={p.id} className="space-y-3 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/projects/${p.id}`}
                        className="font-semibold text-slate-900 hover:text-amber-700"
                      >
                        {p.projectName}
                      </Link>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Estimator: {p.ownerName ?? "—"} &middot; {p.boqItemCount}{" "}
                        BOQ &middot; {formatDate(p.estimateApproval?.submittedAt)}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-bold text-slate-950 tabular-nums">
                      {formatINR(p.estimate.grandTotal)}
                    </span>
                  </div>

                  <dl className="grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3 text-xs sm:grid-cols-4">
                    <div>
                      <dt className="text-[10px] uppercase text-slate-500">Subtotal</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(p.estimate.subtotal)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] uppercase text-slate-500">Overhead</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(p.estimate.overheadAmount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] uppercase text-slate-500">Profit</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(p.estimate.profitAmount)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] uppercase text-slate-500">Tax</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums">
                        {formatINR(p.estimate.taxAmount)}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/projects/${p.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Review
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleApprove(p)}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectError(null);
                        setRejectReason("");
                        setRejectTarget(p);
                      }}
                      disabled={isBusy}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 disabled:opacity-60"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Required Rejection Reason Modal */}
      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Reject estimate"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl bg-slate-950 px-5 py-4 text-white">
              <h3 className="text-sm font-semibold">
                Reject Estimate — {rejectTarget.projectName}
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="space-y-3 p-5">
              <label
                htmlFor="dashboard-reject-reason"
                className="block text-xs font-semibold text-slate-700"
              >
                Rejection Reason <span className="text-red-500">*</span>
              </label>
              <textarea
                id="dashboard-reject-reason"
                rows={3}
                value={rejectReason}
                onChange={(e) => {
                  setRejectReason(e.target.value);
                  setRejectError(null);
                }}
                placeholder="Explain what needs correction before resubmission..."
                maxLength={1000}
                className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
              />
              {rejectError && (
                <p role="alert" className="text-xs text-red-600">
                  {rejectError}
                </p>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectTarget(null)}
                  className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReject}
                  disabled={busyId === rejectTarget.id}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {busyId === rejectTarget.id && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  Reject Estimate
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
