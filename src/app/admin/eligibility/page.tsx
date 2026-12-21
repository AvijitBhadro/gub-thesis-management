import type { Metadata } from "next";
import { Suspense } from "react";
import { EligibilityPolicyForm } from "@/components/admin/EligibilityPolicyForm";
import { DashboardLoading, DashboardShell } from "@/components/auth/DashboardShell";
import { Card } from "@/components/student/ui";
import { requireRole } from "@/lib/auth/dal";
import { readEligibilityPolicy } from "@/lib/eligibility-policy";
import { prisma } from "@/lib/prisma";

export const metadata: Metadata = { title: "Thesis eligibility settings" };

async function EligibilitySettings() {
  const admin = await requireRole("ADMIN");
  const policy = await readEligibilityPolicy(prisma);

  return (
    <DashboardShell name={admin.name} role="ADMIN" heading="Thesis eligibility settings">
      <div className="mt-6 max-w-3xl">
        <Card title="General academic requirements">
          <p className="mb-5 text-sm text-muted">
            These settings apply to all students. Complete academic information is required.
            Supervisors may apply additional criteria.
          </p>
          {!policy && <p role="alert" className="mb-4 text-sm text-danger">The eligibility policy is unavailable. Save valid settings to restore it.</p>}
          <EligibilityPolicyForm initialValues={{
            minCredits: policy?.minCredits.toString() ?? "",
            minCreditsEnabled: policy?.minCreditsEnabled ?? false,
            minCgpa: policy?.minCgpa.toFixed(2) ?? "",
            minCgpaEnabled: policy?.minCgpaEnabled ?? false,
          }} />
        </Card>
      </div>
    </DashboardShell>
  );
}

export default function EligibilitySettingsPage() {
  return (
    <Suspense fallback={<DashboardLoading />}>
      <EligibilitySettings />
    </Suspense>
  );
}
