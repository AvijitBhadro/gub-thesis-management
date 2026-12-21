import { ThesisStatus } from "@/components/continuing-theses/ThesisStatus";
import { teamReference } from "@/lib/format";
import { Suspense } from "react";
import { DashboardLoading, DashboardShell } from "@/components/auth/DashboardShell";
import { PortalLink } from "@/components/research-cells/Details";
import { Card, EmptyState } from "@/components/student/ui";
import { formatDhakaDateTime, SEMESTER_LABELS } from "@/lib/academic-periods/schedule";
import { requireRole } from "@/lib/auth/dal";
import { listSupervision } from "@/lib/review/queries";
import { listSupervisorTransfers } from "@/lib/continuing-theses/transfer-queries";
import { TransferList } from "@/components/continuing-theses/TransferCases";
import { getOutcomePeriod, listCompletedSupervision } from "@/lib/continuing-theses/queries";
import { currentStage, outcomeWindow, STAGE_LABELS } from "@/lib/continuing-theses/stages";

export const metadata = { title: "Confirmed supervision" };

async function Content() {
  const user = await requireRole("FACULTY");
  const [assignments, transfers, completed, period] = await Promise.all([listSupervision(user.id), listSupervisorTransfers(user.id), listCompletedSupervision(user.id), getOutcomePeriod()]);
  return <DashboardShell name={user.name} role="FACULTY" heading="Confirmed supervision">
    <div className="mt-6 space-y-5">
      <Card title="Your supervised teams">
        {assignments.length ? <ul className="divide-y divide-border">{assignments.map(item => <li key={item.id} className="break-words py-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <PortalLink href={`/faculty/supervision/${item.id}`}>{item.topicRevisions[0]?.title ?? item.title}</PortalLink>
            <ThesisStatus reason={null} />
          </div>
          <p className="text-sm text-muted">{teamReference(item.team.name)} · {SEMESTER_LABELS[item.proposal.semester]} {item.proposal.academicYear}</p>
          <p className="text-sm text-muted">{STAGE_LABELS[currentStage(item.semesterOutcomes[0])]} · Allocated {formatDhakaDateTime(item.allocatedAt)}</p>
          <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {outcomeWindow(period, item.proposal, item.semesterOutcomes[0]?.academicPeriod) === "CURRENT" ?
              <PortalLink href={`/faculty/supervision/${item.id}#progress`}>Review semester outcome</PortalLink> :
              <span className="text-muted">Awaiting the next eligible period</span>}
            <PortalLink href={`/faculty/supervision/communication?thesis=${item.id}`}>Team communication</PortalLink>
          </div>
        </li>)}</ul> : <EmptyState title="No confirmed supervision">Allocated teams will appear here.</EmptyState>}
      </Card>
      {completed.length > 0 && <Card title="Completed theses">
        <ul className="divide-y divide-border">{completed.map(item => <li key={item.id} className="break-words py-3">
          <PortalLink href={`/faculty/supervision/${item.id}`}>{teamReference(item.team.name)}</PortalLink>
          {item.endedAt && <p className="text-sm text-muted">Completed {formatDhakaDateTime(item.endedAt)}</p>}
        </li>)}</ul>
      </Card>}
      <Card title="Membership transfer cases">
        <TransferList cases={transfers} base="/faculty/supervision/transfers" />
      </Card>
    </div>
  </DashboardShell>;
}

export default function Page() {
  return <Suspense fallback={<DashboardLoading />}><Content /></Suspense>;
}
