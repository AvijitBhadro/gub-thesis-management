import type { Metadata } from "next";
import { Suspense } from "react";
import { PendingRegistrations } from "@/components/admin/PendingRegistrations";
import { DashboardLoading, DashboardShell } from "@/components/auth/DashboardShell";
import { getStudentRegistrations } from "@/lib/admin/registrations";

export const metadata: Metadata = { title: "Student verification" };

async function StudentVerification() {
  const { adminName, total, approved, pending } = await getStudentRegistrations();
  const summary = [
    { label: "Total registered students", value: total },
    { label: "Awaiting verification", value: pending.length },
    { label: "Approved students", value: approved },
  ];

  return (
    <DashboardShell name={adminName} role="ADMIN" heading="Student account verification">
      <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-4">
        {summary.map(({ label, value }) => (
          <div key={label} className="panel flex flex-col justify-between p-2.5 sm:p-4">
            <dt className="text-xs font-medium text-muted sm:text-sm">{label}</dt>
            <dd className="mt-1 text-xl font-semibold tabular-nums text-brand sm:text-2xl">{value}</dd>
          </div>
        ))}
      </dl>
      <PendingRegistrations registrations={pending} />
    </DashboardShell>
  );
}

export default function StudentVerificationPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <StudentVerification />
    </Suspense>
  );
}
