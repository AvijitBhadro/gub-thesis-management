import { Suspense } from "react";
import { DashboardLoading, DashboardShell } from "@/components/auth/DashboardShell";
import { Summary } from "@/components/dashboard/Summary";
import { PortalLink } from "@/components/research-cells/Details";
import { Card, EmptyState, StatusBadge } from "@/components/student/ui";
import { formatAcademicPeriodName } from "@/lib/format";
import { getFacultyDashboard } from "@/lib/review/dashboard";

export const metadata = { title: "Faculty dashboard" };

async function FacultyDashboard() {
  const { user, workload, teams, period, reviews, transfers } = await getFacultyDashboard();
  const remaining = workload && !workload.reconcile && workload.limit !== null
    ? Math.max(0, workload.limit - workload.assigned) : null;
  return <DashboardShell name={user.name} role="FACULTY" heading="Supervision overview">
    <div className="space-y-5">
      {workload ? <div className="space-y-2">
        <Summary items={[
          { label: "Assigned teams", value: workload.assigned },
          { label: "Team limit", value: workload.limit ?? "Unlimited" },
          { label: "Places remaining", value: workload.reconcile ? "Check records" : remaining ?? "Unlimited" },
          { label: "Ongoing theses", value: teams.length, href: "/faculty/supervision" },
        ]} />
        <p className="text-sm text-muted">
          {workload.reconcile ? "Allocation records need reconciliation. Contact an Administrator." :
            remaining === 0 ? "No capacity for new allocations." : "Proposal preferences do not reserve places."}
          {" "}Assigned teams include confirmed legacy allocations.
        </p>
      </div> : <p role="status" className="panel">A faculty profile is required to display capacity.</p>}

      {reviews && <Card title="Research Cell Head" badge={<PortalLink href="/faculty/review">Review proposals</PortalLink>}>
        <ul className="divide-y divide-border">
          {reviews.queues.map(cell => <li key={cell.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0">
            <PortalLink href={`/faculty/review/${cell.id}`}>{cell.name} · {cell.code}</PortalLink>
            <div className="flex flex-wrap gap-2">
              <StatusBadge label={`${cell.submitted} submitted`} tone={cell.submitted ? "warning" : "neutral"} />
              <StatusBadge label={`${cell.reviewing} under review`} tone={cell.reviewing ? "info" : "neutral"} />
            </div>
          </li>)}
        </ul>
        {reviews.cases.map(row => <p key={row.id} className="border-t border-border pt-3">
          <PortalLink href={`/faculty/review/reassignments/${row.id}`}>Review reassignment · {row.team}</PortalLink>
        </p>)}
      </Card>}

      {transfers.length > 0 && <Card title="Transfers awaiting your decision">
        <ul className="space-y-2">{transfers.map(row => <li key={row.id}>
          <PortalLink href={`/faculty/supervision/transfers/${row.id}`}>Review transfer · {row.name}</PortalLink>
        </li>)}</ul>
      </Card>}

      <Card title="Supervised teams" badge={<StatusBadge label={period ? formatAcademicPeriodName(period) : "No current period"} tone="neutral" />}>
        {teams.length ? <ul className="divide-y divide-border">
          {teams.map(team => <li key={team.id} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0">
            <div className="min-w-0 flex-1 basis-64">
              <PortalLink href={`/faculty/supervision/${team.id}`}>{team.title}</PortalLink>
              <p className="mt-1 text-sm wrap-anywhere text-muted">{team.name}</p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge label={`Thesis ${team.stage}`} tone="info" />
              <span className="text-sm text-muted">{team.window === "CURRENT" ? "Review semester outcome" :
                team.window === "WAIT" ? "Awaiting next period" : "Awaiting eligible period"}</span>
              <PortalLink href={`/faculty/supervision/communication?thesis=${team.id}`}>Messages</PortalLink>
            </div>
          </li>)}
        </ul> : <EmptyState title="No ongoing theses">Newly allocated teams will appear here.</EmptyState>}
        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-3 border-t border-border pt-4">
          <PortalLink href="/faculty/supervision">Confirmed supervision</PortalLink>
          <PortalLink href="/faculty/supervision/communication">Communication</PortalLink>
          <PortalLink href="/faculty/profile">Profile and affiliations</PortalLink>
        </div>
      </Card>
    </div>
  </DashboardShell>;
}

export default function FacultyDashboardPage() {
  return <Suspense fallback={<DashboardLoading />}><FacultyDashboard /></Suspense>;
}
