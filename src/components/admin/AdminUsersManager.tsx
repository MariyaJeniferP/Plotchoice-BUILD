"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from "lucide-react";
import type { AccountStatus, Role } from "@/generated/prisma/enums";
import { ThemedSelect } from "@/components/ui/ThemedSelect";
import { createAdminUserSchema } from "@/lib/validation/admin-user";

export interface AdminUserItem {
  id: string;
  name: string;
  email: string;
  role: Role | null;
  status: AccountStatus;
  createdAt: string;
}

interface AdminUsersManagerProps {
  initialUsers: AdminUserItem[];
  currentUserId: string;
}

const ROLE_OPTIONS = [
  { value: "ADMIN", label: "Admin" },
  { value: "ESTIMATOR", label: "Estimator" },
  { value: "VIEWER", label: "Viewer" },
];

const ROLE_BADGE: Record<Role, string> = {
  ADMIN: "border-amber-300 bg-amber-50 text-amber-800",
  ESTIMATOR: "border-slate-300 bg-slate-100 text-slate-700",
  VIEWER: "border-sky-200 bg-sky-50 text-sky-700",
};

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function AdminUsersManager({
  initialUsers,
  currentUserId,
}: AdminUsersManagerProps) {
  const [users, setUsers] = useState<AdminUserItem[]>(initialUsers);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  const pendingUsers = users.filter((u) => u.status === "PENDING");
  const activeUsers = users.filter((u) => u.status === "ACTIVE");
  const rejectedUsers = users.filter((u) => u.status === "REJECTED");

  // Create user modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "ESTIMATOR" as Role,
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [createError, setCreateError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Delete confirmation modal
  const [deleting, setDeleting] = useState<AdminUserItem | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  function openCreateModal() {
    setForm({ name: "", email: "", password: "", role: "ESTIMATOR" });
    setFieldErrors({});
    setCreateError(null);
    setCreateOpen(true);
  }

  async function handleCreateUser(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreateError(null);
    setBannerError(null);
    setBannerSuccess(null);

    const parsed = createAdminUserSchema.safeParse(form);
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? "");
        if (key && !nextErrors[key]) nextErrors[key] = issue.message;
      }
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        if (data?.fieldErrors) {
          const nextErrors: Record<string, string> = {};
          for (const [k, v] of Object.entries(data.fieldErrors)) {
            if (Array.isArray(v) && typeof v[0] === "string") {
              nextErrors[k] = v[0];
            }
          }
          setFieldErrors(nextErrors);
        }
        setCreateError(data?.error ?? "Unable to create user.");
        return;
      }

      if (data?.user) {
        setUsers((prev) => [...prev, data.user]);
        setBannerSuccess(`Created user ${data.user.name} (${data.user.role}).`);
      }
      setCreateOpen(false);
    } catch {
      setCreateError("Network error while creating user.");
    } finally {
      setIsCreating(false);
    }
  }

  async function handleApprove(
    target: AdminUserItem,
    role: "ESTIMATOR" | "VIEWER"
  ) {
    setBannerError(null);
    setBannerSuccess(null);
    setBusyUserId(target.id);

    try {
      const res = await fetch(`/api/admin/users/${target.id}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setBannerError(data?.error ?? "Unable to approve registration.");
        return;
      }

      if (data?.user) {
        setUsers((prev) =>
          prev.map((u) => (u.id === target.id ? data.user : u))
        );
        setBannerSuccess(
          `Approved ${data.user.name} as ${role}. They can now sign in.`
        );
      }
    } catch {
      setBannerError("Network error while approving registration.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleReject(target: AdminUserItem) {
    setBannerError(null);
    setBannerSuccess(null);
    setBusyUserId(target.id);

    try {
      const res = await fetch(`/api/admin/users/${target.id}/reject`, {
        method: "POST",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setBannerError(data?.error ?? "Unable to reject registration.");
        return;
      }

      if (data?.user) {
        setUsers((prev) =>
          prev.map((u) => (u.id === target.id ? data.user : u))
        );
        setBannerSuccess(`Rejected registration for ${data.user.name}.`);
      }
    } catch {
      setBannerError("Network error while rejecting registration.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleRoleChange(target: AdminUserItem, nextRole: string) {
    if (nextRole === target.role) return;
    setBannerError(null);
    setBannerSuccess(null);
    setBusyUserId(target.id);

    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setBannerError(data?.error ?? "Unable to update user role.");
        return;
      }

      if (data?.user) {
        setUsers((prev) =>
          prev.map((u) => (u.id === target.id ? data.user : u))
        );
        setBannerSuccess(`Updated ${data.user.name}'s role to ${data.user.role}.`);
      }
    } catch {
      setBannerError("Network error while updating role.");
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deleting) return;
    setDeleteError(null);
    setBannerError(null);
    setBannerSuccess(null);
    setIsDeleting(true);

    try {
      const res = await fetch(`/api/admin/users/${deleting.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setDeleteError(data?.error ?? "Unable to delete user.");
        return;
      }

      setUsers((prev) => prev.filter((u) => u.id !== deleting.id));
      setBannerSuccess(`Deleted user ${deleting.name}.`);
      setDeleting(null);
    } catch {
      setDeleteError("Network error while deleting user.");
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Dark Navy Header */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-950 px-6 py-5 text-white shadow-sm">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-16 -right-16 h-48 w-48 rounded-full bg-amber-500/20 blur-3xl"
        />
        <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-400">
              Administration
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
              User Management
            </h1>
            <p className="mt-0.5 text-sm text-slate-300">
              Create accounts, manage role permissions, and safeguard Admin
              access.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border border-slate-800 bg-slate-900/90 px-3.5 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                Active Users
              </p>
              <p className="mt-0.5 text-sm font-bold text-amber-400 tabular-nums">
                {activeUsers.length}
              </p>
            </div>

            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
                Pending
              </p>
              <p className="mt-0.5 text-sm font-bold text-amber-300 tabular-nums">
                {pendingUsers.length}
              </p>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-slate-950 shadow-xs transition hover:bg-amber-400 focus:outline-none focus:ring-2 focus:ring-amber-300 focus:ring-offset-2 focus:ring-offset-slate-950"
            >
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              Add User
            </button>
          </div>
        </div>
      </section>

      {bannerError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{bannerError}</span>
        </div>
      )}

      {bannerSuccess && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          {bannerSuccess}
        </div>
      )}

      {/* Pending Registrations Section */}
      <section
        aria-label="Pending registrations"
        className="overflow-hidden rounded-2xl border border-amber-200/90 bg-white shadow-xs"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-amber-50/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-700">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Pending Registrations
              </h2>
              <p className="text-xs text-slate-600">
                Approve new accounts as Estimator or Viewer, or reject requests.
              </p>
            </div>
          </div>
          <span className="rounded-full border border-amber-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-amber-800 tabular-nums">
            {pendingUsers.length} pending
          </span>
        </div>

        {pendingUsers.length === 0 ? (
          <p className="px-5 py-6 text-center text-xs text-slate-500">
            No pending registrations awaiting approval.
          </p>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-slate-100 text-left text-sm">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-3">Name</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Registered</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {pendingUsers.map((u) => {
                    const isBusy = busyUserId === u.id;
                    return (
                      <tr key={u.id} className="transition hover:bg-amber-50/35">
                        <td className="px-5 py-3.5 font-semibold text-slate-900">
                          {u.name}
                        </td>
                        <td className="px-4 py-3.5 text-slate-600">{u.email}</td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {formatDate(u.createdAt)}
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleApprove(u, "ESTIMATOR")}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                              ) : (
                                <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                              )}
                              Approve as Estimator
                            </button>
                            <button
                              type="button"
                              onClick={() => handleApprove(u, "VIEWER")}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 transition hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                              Approve as Viewer
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReject(u)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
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

            {/* Mobile Cards */}
            <div className="divide-y divide-slate-100 md:hidden">
              {pendingUsers.map((u) => {
                const isBusy = busyUserId === u.id;
                return (
                  <article key={u.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-slate-900">
                          {u.name}
                        </p>
                        <p className="truncate text-xs text-slate-500">
                          {u.email}
                        </p>
                      </div>
                      <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                        {formatDate(u.createdAt)}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleApprove(u, "ESTIMATOR")}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        Approve as Estimator
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(u, "VIEWER")}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Approve as Viewer
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(u)}
                        disabled={isBusy}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        Reject
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </section>

      {/* Active Users Desktop Table */}
      <div className="hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs md:block">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-950 text-[11px] font-semibold uppercase tracking-wider text-slate-300">
              <tr>
                <th className="rounded-tl-2xl px-5 py-3.5">Name</th>
                <th className="px-4 py-3.5">Email</th>
                <th className="px-4 py-3.5">Role</th>
                <th className="px-4 py-3.5">Created Date</th>
                <th className="rounded-tr-2xl px-5 py-3.5 text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {activeUsers.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-sm text-slate-500"
                  >
                    <Users className="mx-auto mb-2 h-6 w-6 text-slate-300" aria-hidden="true" />
                    No active users found.
                  </td>
                </tr>
              ) : (
                activeUsers.map((u) => {
                  const isSelf = u.id === currentUserId;
                  const isBusy = busyUserId === u.id;
                  const roleValue = u.role ?? "VIEWER";
                  return (
                    <tr
                      key={u.id}
                      className="transition hover:bg-amber-50/35"
                    >
                      <td className="px-5 py-3.5 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <span>{u.name}</span>
                          {isSelf && (
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              You
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600">{u.email}</td>
                      <td className="px-4 py-3.5">
                        {isSelf ? (
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE[roleValue]}`}
                          >
                            {roleValue}
                          </span>
                        ) : (
                          <div className="w-36">
                            <ThemedSelect
                              ariaLabel={`Role for ${u.name}`}
                              value={roleValue}
                              onChange={(val) => handleRoleChange(u, val)}
                              disabled={isBusy}
                              size="sm"
                              options={ROLE_OPTIONS}
                            />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                        {formatDate(u.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setDeleteError(null);
                            setDeleting(u);
                          }}
                          disabled={isSelf || isBusy}
                          title={
                            isSelf
                              ? "You cannot delete your own account"
                              : `Delete ${u.name}`
                          }
                          aria-label={`Delete ${u.name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {isBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Active Users Mobile Cards */}
      <div className="grid grid-cols-1 gap-4 md:hidden">
        {activeUsers.map((u) => {
          const isSelf = u.id === currentUserId;
          const isBusy = busyUserId === u.id;
          const roleValue = u.role ?? "VIEWER";
          return (
            <article
              key={u.id}
              className="space-y-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate font-semibold text-slate-900">
                      {u.name}
                    </p>
                    {isSelf && (
                      <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        You
                      </span>
                    )}
                  </div>
                  <p className="truncate text-xs text-slate-500">{u.email}</p>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500 tabular-nums">
                  {formatDate(u.createdAt)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-3">
                {isSelf ? (
                  <span
                    className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE[roleValue]}`}
                  >
                    {roleValue}
                  </span>
                ) : (
                  <div className="w-36">
                    <ThemedSelect
                      ariaLabel={`Role for ${u.name}`}
                      value={roleValue}
                      onChange={(val) => handleRoleChange(u, val)}
                      disabled={isBusy}
                      size="sm"
                      options={ROLE_OPTIONS}
                    />
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setDeleteError(null);
                    setDeleting(u);
                  }}
                  disabled={isSelf || isBusy}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              </div>
            </article>
          );
        })}
      </div>

      {/* Rejected Registrations Section */}
      {rejectedUsers.length > 0 && (
        <section
          aria-label="Rejected registrations"
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Rejected Registrations
            </h2>
            <span className="rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 tabular-nums">
              {rejectedUsers.length}
            </span>
          </div>
          <div className="divide-y divide-slate-100">
            {rejectedUsers.map((u) => (
              <div
                key={u.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-slate-900">{u.name}</p>
                  <p className="text-xs text-slate-500">
                    {u.email} &middot; {formatDate(u.createdAt)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                    REJECTED
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleting(u);
                    }}
                    disabled={busyUserId === u.id}
                    aria-label={`Delete ${u.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Create User Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Create new user"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 bg-slate-950 px-5 py-4 text-white rounded-t-2xl">
              <h2 className="text-base font-semibold">Add New User</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close modal"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} noValidate className="space-y-4 p-5">
              {createError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{createError}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-user-name"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="admin-user-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Arun Kumar"
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
                {fieldErrors.name && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.name}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="admin-user-email"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Email Address
                </label>
                <input
                  id="admin-user-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  placeholder="arun@example.com"
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="admin-user-password"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Temporary Password
                </label>
                <input
                  id="admin-user-password"
                  type="password"
                  value={form.password}
                  onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                  placeholder="Min 8 characters with letters & numbers"
                  className="block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                />
                {fieldErrors.password && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="admin-user-role"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Role
                </label>
                <ThemedSelect
                  id="admin-user-role"
                  ariaLabel="Select role for new user"
                  value={form.role}
                  onChange={(val) => setForm((f) => ({ ...f, role: val as Role }))}
                  options={ROLE_OPTIONS}
                />
                {fieldErrors.role && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.role}</p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-400 disabled:opacity-60"
                >
                  {isCreating && (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  )}
                  {isCreating ? "Creating..." : "Create User"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm user deletion"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-slate-900">
                  Delete {deleting.name}?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  This action cannot be undone. Deleting{" "}
                  <span className="font-semibold text-slate-900">
                    {deleting.email}
                  </span>{" "}
                  will also permanently delete{" "}
                  <span className="font-semibold text-red-700">
                    all of their projects and notifications
                  </span>
                  .
                </p>
              </div>
            </div>

            {deleteError && (
              <div
                role="alert"
                className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {deleteError}
              </div>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleting(null)}
                disabled={isDeleting}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {isDeleting && (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                )}
                {isDeleting ? "Deleting..." : "Delete User"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
