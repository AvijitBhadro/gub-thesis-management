import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { DASHBOARD_BY_ROLE } from "@/config/auth";
import { getCurrentUser } from "@/lib/auth/dal";

export const metadata: Metadata = { title: "Sign in" };

async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(DASHBOARD_BY_ROLE[user.role]);
  return null;
}

export default function LoginPage() {
  return (
    <main className="grid min-h-screen flex-1 lg:grid-cols-[1.1fr_1fr]">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>

      <section className="flex flex-col justify-between gap-8 bg-brand px-5 py-5 text-white sm:px-8 lg:px-14 lg:py-12">
        <p className="hidden text-sm font-medium uppercase tracking-widest text-white/80 lg:block">
          Academic portal
        </p>
        <div className="max-w-md">
          <div className="mb-5 hidden h-1 w-14 bg-accent lg:block" />
          <h1 className="text-base font-semibold leading-tight lg:text-4xl">
            GUB Thesis Management
          </h1>
          <p className="mt-4 hidden leading-relaxed text-white/85 lg:block">
            Manage thesis teams, supervision and academic progress.
          </p>
        </div>
        <p className="hidden text-sm text-white/70 lg:block">
          Student, faculty and Administrator portal
        </p>
      </section>

      <section className="flex items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <p className="mt-1 mb-7 text-sm text-muted">
            Use your university account to continue.
          </p>
          <LoginForm />
          <p className="mt-6 text-sm text-muted">
            New student?{" "}
            <Link href="/register" className="font-medium text-brand underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}
