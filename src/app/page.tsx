import { Suspense } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";

async function HomeRedirect() {
  const user = await getCurrentUser();
  redirect(user ? "/dashboard" : "/login");
  return null;
}

export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-50" />}>
      <HomeRedirect />
    </Suspense>
  );
}
