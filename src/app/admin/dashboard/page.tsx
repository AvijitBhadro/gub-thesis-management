import { Suspense } from "react";
import { DashboardLoading, DashboardShell } from "@/components/auth/DashboardShell";
import { Summary } from "@/components/dashboard/Summary";
import { PortalLink } from "@/components/research-cells/Details";
import { AcademicPeriodCard } from "@/components/student/AcademicPeriodCard";
import { Card, StatusBadge } from "@/components/student/ui";
import { getCurrentAcademicPeriod } from "@/lib/academic-periods/periods";
import { getAdminDashboard } from "@/lib/admin/registrations";

export const metadata = { title: "Administrator dashboard" };

async function AdminDashboard() {
  const data = await getAdminDashboard();
  const period = await getCurrentAcademicPeriod().catch(() => undefined);
  const queues = [
    { label: "Student verification", href: "/admin/verification", count: data.pending, unit: "pending" },
    { label: "Withdrawal clearance", href: "/admin/theses/withdrawal-interventions", count: data.holds, unit: "on hold" },
    { label: "Team transfers", href: "/admin/theses/membership-changes", count: data.transfers, unit: "open" },
    { label: "Supervisor reassignments", href: "/admin/theses/reassignments", count: data.reassignments, unit: "open" },
  ];
  return <DashboardShell name={data.admin.name} role="ADMIN" heading="Institutional overview">
    <div className="space-y-5">
      <Summary items={[
        { label: "Registered students", value: data.students, href: "/admin/verification" },
        { label: "Active faculty", value: data.faculty, href: "/admin/faculty" },
        { label: "Active research cells", value: data.cells, href: "/admin/research-cells" },
        { label: "Ongoing theses", value: data.ongoing, href: "/admin/theses" },
      ]} />
      <div className="grid items-start gap-5 xl:grid-cols-[1.1fr_1fr]">
        <Card title="Registration and case queues">
          <ul className="divide-y divide-border">
            {queues.map(({ label, href, count, unit }) => (
              <li key={href} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0">
                <PortalLink href={href}>{label}</PortalLink>
                <StatusBadge label={`${count} ${unit}`} tone={!count ? "neutral" : unit === "open" ? "info" : "warning"} />
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted">Open cases include those awaiting decisions or cancellation.</p>
        </Card>
        <Card title="Academic administration">
          <dl className="space-y-4 text-sm">
            <div><dt><PortalLink href="/admin/academic-periods">Academic periods</PortalLink></dt>
              <dd className="mt-1 text-muted">Manage drafts, publication and scheduled windows.</dd></div>
            <div><dt><PortalLink href="/admin/eligibility">Thesis eligibility</PortalLink></dt>
              <dd className="mt-1 text-muted">Review credit and CGPA requirements for participation.</dd></div>
            <div><dt><PortalLink href="/admin/theses?state=unavailable">Unavailable supervisors</PortalLink></dt>
              <dd className="mt-1 text-muted">Check ongoing theses that may need reassignment.</dd></div>
          </dl>
        </Card>
      </div>
      <AcademicPeriodCard period={period} />
    </div>
  </DashboardShell>;
}

export default function AdminDashboardPage() {
  return <Suspense fallback={<DashboardLoading />}><AdminDashboard /></Suspense>;
}
