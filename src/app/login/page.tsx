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

// What the system takes off people's hands, in the order a thesis meets it.
const SOLVES = [
  "Eligibility and team size are checked for you",
  "Proposals reach the right Research Cell Head, with feedback kept",
  "Supervisor capacity and stage results stay in one record",
];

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

      <section className="flex flex-col justify-center px-6 pt-10 pb-8 sm:px-10 lg:px-16 lg:py-16 xl:px-24">
        <div className="max-w-md">
          <Image
            src={gubLogo}
            alt="Green University of Bangladesh"
            className="h-auto w-44 lg:w-52"
            sizes="(min-width: 1024px) 208px, 176px"
            loading="eager"
            fetchPriority="high"
          />
          <h1 className="mt-8 text-2xl leading-tight font-semibold tracking-tight text-foreground lg:mt-10 lg:text-[1.75rem]">
            Thesis Management System
          </h1>
          <p className="mt-3 text-[0.9375rem] leading-relaxed text-muted lg:text-base">
            For students, faculty supervisors and administrators to manage thesis teams, supervision and academic progress.
          </p>

          <ul className="mt-10 hidden space-y-3 border-t border-border pt-8 text-sm leading-snug text-foreground/80 lg:block">
            {SOLVES.map(item => (
              <li key={item} className="flex gap-3">
                <span aria-hidden className="mt-[0.4rem] size-1.5 shrink-0 rounded-full bg-brand" />
                {item}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex items-start justify-center bg-background px-6 py-10 sm:px-10 lg:items-center lg:py-16">
        <div className="w-full max-w-sm">
          <h2 className="text-[1.375rem] leading-tight font-semibold tracking-tight">Sign in</h2>
          <p className="mt-1.5 mb-7 text-sm text-muted">Access your thesis management account.</p>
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
