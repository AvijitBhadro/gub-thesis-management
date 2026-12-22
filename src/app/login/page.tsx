import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { DASHBOARD_BY_ROLE } from "@/config/auth";
import { getCurrentUser } from "@/lib/auth/dal";
import gubLogo from "../../../public/gub-logo.png";

export const metadata: Metadata = { title: "Sign in" };


async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(DASHBOARD_BY_ROLE[user.role]);
  return null;
}

export default function LoginPage() {
  return (
    <main className="flex min-h-screen flex-1 items-center justify-center bg-surface px-5 py-12 sm:px-8">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>

      <div className="grid w-full max-w-[66rem] items-center gap-10 lg:grid-cols-[1fr_24rem] lg:gap-20">
        <section className="max-w-xl">
          <Image
            src={gubLogo}
            alt="Green University of Bangladesh"
            className="h-auto w-56 sm:w-64 lg:w-80"
            sizes="(min-width: 1024px) 320px, (min-width: 640px) 256px, 224px"
            loading="eager"
            fetchPriority="high"
          />
          <h1 className="mt-8 text-[1.75rem] leading-tight font-semibold tracking-tight text-foreground sm:text-[2rem] lg:mt-10 lg:text-[2.5rem]">
            Thesis Management System
          </h1>
          <p className="mt-3 text-base leading-relaxed text-muted lg:mt-4 lg:text-lg">
            For students, faculty supervisors and administrators to manage thesis teams, supervision and academic progress.
          </p>
        </section>

        <section className="w-full max-w-md rounded-panel border border-border bg-background p-6 sm:p-8">
          <h2 className="text-xl leading-tight font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1.5 mb-6 text-sm text-muted">Access your thesis management account.</p>
          <LoginForm />
          <p className="mt-6 text-sm text-muted">
            New student?{" "}
            <Link href="/register" className="font-medium text-brand underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
