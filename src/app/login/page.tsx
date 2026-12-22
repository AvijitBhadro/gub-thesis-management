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

const DISCLAIMER = "Academic prototype for IDP II. Not an official university service.";

async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(DASHBOARD_BY_ROLE[user.role]);
  return null;
}

export default function LoginPage() {
  return (
    <main className="grid min-h-screen flex-1 grid-rows-[auto_1fr] bg-surface lg:grid-cols-2 lg:grid-rows-none">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>

      <section className="flex flex-col justify-center px-6 pt-10 pb-8 sm:px-10 lg:relative lg:px-16 lg:py-16 xl:px-24">
        <div className="max-w-md">
          <Image
            src={gubLogo}
            alt="Green University of Bangladesh"
            className="h-auto w-48 lg:w-60"
            sizes="(min-width: 1024px) 240px, 192px"
            loading="eager"
            fetchPriority="high"
          />
          <h1 className="mt-8 text-2xl font-semibold tracking-tight text-foreground lg:mt-12 lg:text-3xl">
            Thesis Management System
          </h1>
          <p className="mt-3 max-w-md leading-relaxed text-muted">
            For students, faculty supervisors and administrators to manage thesis teams, supervision and academic progress.
          </p>
        </div>
        <p className="hidden text-xs text-muted lg:absolute lg:bottom-10 lg:block">{DISCLAIMER}</p>
      </section>

      <section className="flex items-start justify-center bg-background px-6 py-10 sm:px-10 lg:items-center lg:py-16">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <p className="mt-1 mb-7 text-sm text-muted">Access your thesis management account.</p>
          <LoginForm />
          <p className="mt-6 text-sm text-muted">
            New student?{" "}
            <Link href="/register" className="font-medium text-brand underline underline-offset-4">
              Create an account
            </Link>
          </p>
          <p className="mt-10 text-xs leading-relaxed text-muted lg:hidden">{DISCLAIMER}</p>
        </div>
      </section>
    </main>
  );
}
