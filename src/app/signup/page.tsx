import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignupForm } from "@/components/auth/SignupForm";
import { getCurrentUser } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Create account | Plotchoice Build",
  description:
    "Create your Plotchoice Build account to prepare construction BOQ tables and accurate cost estimates.",
};

async function RedirectIfAuthenticated() {
  const user = await getCurrentUser();
  if (user) {
    redirect("/dashboard");
  }
  return null;
}

export default function SignupPage() {
  return (
    <>
      <Suspense fallback={null}>
        <RedirectIfAuthenticated />
      </Suspense>
      <AuthShell
        title="Create your account"
        subtitle="Get started with Plotchoice Build to estimate construction projects."
        footer={
          <>
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-semibold text-amber-700 underline-offset-4 transition hover:text-amber-800 hover:underline"
            >
              Sign in
            </Link>
          </>
        }
      >
        <SignupForm />
      </AuthShell>
    </>
  );
}
