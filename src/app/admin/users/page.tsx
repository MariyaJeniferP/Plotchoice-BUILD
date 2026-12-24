import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { AdminUsersManager } from "@/components/admin/AdminUsersManager";
import { AppShell } from "@/components/layout/AppShell";
import { getCurrentUser } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { isAdmin } from "@/lib/rbac";

export const metadata: Metadata = {
  title: "User Management | Plotchoice Build",
  description: "Manage registered users, roles, and access permissions.",
};

function AdminUsersSkeleton() {
  return (
    <div className="min-h-screen bg-slate-50 p-5 sm:p-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <div className="h-24 animate-pulse rounded-2xl bg-slate-200" />
        <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />
      </div>
    </div>
  );
}

async function AdminUsersContent() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  if (!isAdmin(user)) {
    return (
      <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
        <div className="mx-auto max-w-lg rounded-2xl border border-red-200 bg-white p-8 text-center shadow-xs">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-xl font-semibold text-slate-900">
            Access Denied
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Only administrators can access User Management.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex items-center justify-center rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Back to Dashboard
          </Link>
        </div>
      </AppShell>
    );
  }

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
    },
    orderBy: { createdAt: "asc" },
  });

  const serializedUsers = users.map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    role: u.role,
    status: u.status,
    createdAt: u.createdAt.toISOString(),
  }));

  return (
    <AppShell user={{ name: user.name, email: user.email, role: user.role }}>
      <AdminUsersManager
        initialUsers={serializedUsers}
        currentUserId={user.id}
      />
    </AppShell>
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense fallback={<AdminUsersSkeleton />}>
      <AdminUsersContent />
    </Suspense>
  );
}
