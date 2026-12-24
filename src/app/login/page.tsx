import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Sign in | Plotchoice Build",
  description:
    "Sign in to Plotchoice Build to manage construction BOQ items, material rates, and project cost estimates.",
};

async function RedirectIfAuthenticated() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/dashboard");
  }
  return null;
}

export default function LoginPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfAuthenticated />
      </Suspense>
      <AuthShell
        title="Welcome back"
        subtitle="Sign in to access your projects and construction cost estimates."
        footer={
          <>
            Don&apos;t have an account?{" "}
            <Link
              href="/signup"
              className="font-semibold text-amber-700 underline-offset-4 transition hover:text-amber-800 hover:underline"
            >
              Create an account
            </Link>
          </>
        }
      >
        <LoginForm />
      </AuthShell>
    </>
  );
}
