import type { ReactNode } from "react";
import type { PortalRole } from "@/config/auth";
import { requireRole } from "@/lib/auth/dal";
import { listReviewCells } from "@/lib/review/queries";
import { PortalBrand, PortalFrame } from "./PortalFrame";
import { portalSections } from "./navigation";

const ROLE_LABELS: Record<PortalRole, string> = {
  STUDENT: "Student",
  FACULTY: "Faculty",
  ADMIN: "Administrator",
};

export async function DashboardShell({ name, role, children, heading }: {
  name: string;
  role: PortalRole;
  children: ReactNode;
  heading?: string;
}) {
  const isHead = role === "FACULTY" && (await listReviewCells((await requireRole("FACULTY")).id)).length > 0;
  return (
    <PortalFrame name={name} role={ROLE_LABELS[role]} sections={portalSections(role, isHead)}
      heading={heading ?? `Welcome, ${name}`}>
      {children}
    </PortalFrame>
  );
}

export function DashboardLoading() {
  return (
    <div className="flex min-h-screen flex-1 flex-col">
      <header className="flex h-16 items-center bg-brand px-6 text-white"><PortalBrand /></header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 text-muted sm:px-6">
        <p role="status">Verifying your session…</p>
      </main>
    </div>
  );
}
