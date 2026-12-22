import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { DASHBOARD_BY_ROLE } from "@/config/auth";
import { getCurrentUser } from "@/lib/auth/dal";
import gubLogo from "../../../public/gub-logo-white.png";

export const metadata: Metadata = { title: "Sign in" };

// The thesis journey in the order it happens, shown beside the sign-in form.
const JOURNEY = [
  "Form a team of up to three",
  "Send a proposal to a Research Cell",
  "Work with your assigned supervisor",
  "Pass Stages A, B and C",
];

const DISCLAIMER = "Academic prototype for IDP II. Not an official university service.";

async function RedirectIfSignedIn() {
  const user = await getCurrentUser();
  if (user) redirect(DASHBOARD_BY_ROLE[user.role]);
  return null;
}

export default function LoginPage() {
  return (
    <main className="grid min-h-screen flex-1 grid-rows-[auto_1fr] lg:grid-cols-[1.1fr_1fr] lg:grid-rows-none">
      <Suspense fallback={null}>
        <RedirectIfSignedIn />
      </Suspense>

      <section className="flex flex-col justify-between gap-5 bg-brand px-5 py-6 text-white sm:px-8 lg:gap-10 lg:px-14 lg:py-12">
        <Image
          src={gubLogo}
          alt="Green University of Bangladesh"
          className="h-auto w-36 lg:w-52"
          sizes="(min-width: 1024px) 208px, 144px"
          loading="eager"
          fetchPriority="high"
        />

        <div className="max-w-md">
          <div className="mb-6 hidden h-1 w-14 bg-accent lg:block" />
          <h1 className="text-2xl font-semibold leading-tight tracking-tight lg:text-5xl lg:leading-[1.05]">
            Thesis Management
          </h1>
          <p className="mt-2 text-sm text-white/80 lg:mt-4 lg:text-base">
            Department of Computer Science and Engineering
          </p>

          <ol aria-label="How a thesis moves through the system" className="mt-10 hidden border-l border-white/25 lg:block">
            {JOURNEY.map(step => (
              <li key={step} className="relative py-2 pl-6 text-white/90">
                <span aria-hidden className="absolute top-1/2 -left-[5px] size-2.5 -translate-y-1/2 rounded-full bg-accent" />
                {step}
              </li>
            ))}
          </ol>
        </div>

        <p className="hidden max-w-md text-sm leading-relaxed text-white/70 lg:block">{DISCLAIMER}</p>
      </section>

      <section className="flex items-start justify-center px-4 py-8 sm:px-8 lg:items-center lg:py-10">
        <div className="w-full max-w-sm">
          <h2 className="text-2xl font-semibold">Sign in</h2>
          <p className="mt-1 mb-7 text-sm text-muted">
            Use the email and password for your thesis portal account.
          </p>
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
