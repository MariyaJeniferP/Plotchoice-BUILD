"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  Lock,
  Send,
  XCircle,
} from "lucide-react";
import type { EstimateStatus } from "@/generated/prisma/enums";
import { dispatchNotificationsUpdated } from "@/lib/events";
import type { EstimateApprovalInfo } from "@/lib/projects";

interface EstimateApprovalCardProps {
  projectId: string;
  initialApproval: EstimateApprovalInfo;
  canSubmit: boolean;
  canApprove: boolean;
  compact?: boolean;
}

const STATUS_META: Record<
  EstimateStatus,
  {
    label: string;
    badgeClass: string;
    icon: typeof Clock;
  }
> = {
  DRAFT: {
    label: "Draft",
    badgeClass: "border-slate-300 bg-slate-100 text-slate-700",
    icon: Clock,
  },
  SUBMITTED: {
    label: "Submitted",
    badgeClass: "border-amber-300 bg-amber-50 text-amber-800",
    icon: Send,
  },
  APPROVED: {
    label: "Approved",
    badgeClass: "border-emerald-300 bg-emerald-50 text-emerald-800",
    icon: CheckCircle2,
  },
  REJECTED: {
    label: "Rejected",
    badgeClass: "border-red-300 bg-red-50 text-red-700",
    icon: XCircle,
  },
};

function formatShortDate(iso?: string | null): string | null {
  if (!iso) return null;
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function EstimateStatusBadge({ status }: { status: EstimateStatus }) {
  const meta = STATUS_META[status] ?? STATUS_META.DRAFT;
  const Icon = meta.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function EstimateApprovalCard({
  projectId,
  initialApproval,
  canSubmit,
  canApprove,
  compact = false,
}: EstimateApprovalCardProps) {
  const router = useRouter();
  const [approval, setApproval] =
    useState<EstimateApprovalInfo>(initialApproval);
  const [reviewNote, setReviewNote] = useState("");
  const [busyAction, setBusyAction] = useState<
    "submit" | "approve" | "reject" | null
  >(null);
  const [error, setError] = useState<string | null>(null);

  async function runAction(action: "submit" | "approve" | "reject") {
    setError(null);

    if (action === "reject" && reviewNote.trim().length < 3) {
      setError("Please enter a rejection reason (at least 3 characters).");
      return;
    }

    setBusyAction(action);
    try {
      const res = await fetch(`/api/projects/${projectId}/estimate/${action}`, {
        method: "POST",
        ...(action !== "submit"
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ reviewNote: reviewNote.trim() }),
            }
          : {}),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error ?? `Unable to ${action} estimate right now.`);
        return;
      }
      if (data?.approval) {
        setApproval(data.approval);
      }
      setReviewNote("");
      dispatchNotificationsUpdated();
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setBusyAction(null);
    }
  }

  const showSubmit =
    canSubmit && (approval.status === "DRAFT" || approval.status === "REJECTED");
  const showAdminReview = canApprove && approval.status === "SUBMITTED";
  const isLocked =
    approval.status === "SUBMITTED" || approval.status === "APPROVED";
  const submittedLabel = formatShortDate(approval.submittedAt);
  const reviewedLabel = formatShortDate(approval.reviewedAt);

  return (
    <div
      className={`rounded-xl border border-slate-200/90 bg-slate-50/80 ${
        compact ? "p-3.5" : "p-4"
      }`}
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <FileCheck2
                className="h-3.5 w-3.5 text-amber-600"
                aria-hidden="true"
              />
              Approval Status
            </span>
            <EstimateStatusBadge status={approval.status} />
            {isLocked && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Lock className="h-3 w-3" aria-hidden="true" />
                {approval.status === "APPROVED"
                  ? "Finalized (read-only)"
                  : "Locked awaiting review"}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            {submittedLabel && <span>Submitted {submittedLabel}</span>}
            {reviewedLabel && <span>Reviewed {reviewedLabel}</span>}
            {approval.reviewNote && (
              <span className="text-slate-700">
                {approval.status === "REJECTED" ? "Reason: " : "Note: "}
                <strong className="font-medium text-slate-900">
                  {approval.reviewNote}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showAdminReview && (
            <input
              type="text"
              value={reviewNote}
              onChange={(e) => {
                setReviewNote(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Review note (required to reject)..."
              aria-label="Review note or rejection reason"
              maxLength={1000}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20 sm:w-64"
            />
          )}

          {showSubmit && (
            <button
              type="button"
              onClick={() => runAction("submit")}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busyAction === "submit" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Send className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              )}
              {busyAction === "submit"
                ? "Submitting..."
                : approval.status === "REJECTED"
                  ? "Resubmit for Approval"
                  : "Submit for Approval"}
            </button>
          )}

          {showAdminReview && (
            <>
              <button
                type="button"
                onClick={() => runAction("approve")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busyAction === "approve" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {busyAction === "approve" ? "Approving..." : "Approve"}
              </button>
              <button
                type="button"
                onClick={() => runAction("reject")}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-50 focus:outline-none focus:ring-2 focus:ring-red-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busyAction === "reject" ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {busyAction === "reject" ? "Rejecting..." : "Reject"}
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-2.5 flex items-start gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
