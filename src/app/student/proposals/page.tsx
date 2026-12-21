import { teamReference } from "@/lib/format";
import { Suspense } from "react";
import { DashboardLoading, DashboardShell } from "@/components/auth/DashboardShell";
import { PortalLink } from "@/components/research-cells/Details";
import { ProposalStatus } from "@/components/student/ProposalSummary";
import { Card, EmptyState } from "@/components/student/ui";
import { formatDhakaDateTime } from "@/lib/academic-periods/schedule";
import { requireRole } from "@/lib/auth/dal";
import { proposalMessages, proposalOperations, ProposalError } from "@/lib/proposals/operations";
import { PENDING_PROPOSAL_STATUSES } from "@/lib/proposals/participation";
import { getCurrentStudentThesis } from "@/lib/continuing-theses/queries";
import { listProposals } from "@/lib/proposals/queries";

export const metadata = { title: "Thesis proposals" };

async function Content() {
  const user = await requireRole("STUDENT");
  const [preview, attempts] = await Promise.all([
    proposalOperations.preview(user.id).catch(error => { if (error instanceof ProposalError) return null; throw error; }),
    listProposals(user.id),
  ]);
  const active = attempts.find(attempt => PENDING_PROPOSAL_STATUSES.some(status => status === attempt.status));
  const thesis = !active && preview?.team && preview.code ? await getCurrentStudentThesis(user.id) : null;
  const history = attempts.filter(attempt => attempt.id !== active?.id);
  return (
    <DashboardShell name={user.name} role="STUDENT" heading="Thesis proposals">
      <div className="mt-6 space-y-5">
        {active ? <Card title="Active proposal" badge={<ProposalStatus status={active.status} />}>
          <PortalLink href={`/student/proposals/${active.id}`}>{active.title}</PortalLink>
          <p className="mt-2 text-sm text-muted">{active.researchCellName} · {active.status === "SUBMITTED" ? "Awaiting review by the Research Cell Head." : "The Research Cell Head is reviewing your proposal."}</p>
        </Card> : thesis ? <Card title="Ongoing thesis">
          <PortalLink href="/student/thesis">{thesis.currentTopic.title}</PortalLink>
          <p className="mt-2 text-sm text-muted">Your supervisor is {thesis.supervisorName}. Submitted proposals remain in your personal history below.</p>
        </Card> : <Card title="Submission readiness">
          <p className="text-sm">{preview ? preview.code ? proposalMessages[preview.code] : "Your team can prepare a proposal." : proposalMessages.ACCOUNT}</p>
          {preview?.team && <p className="mt-2 break-words text-sm text-muted">{teamReference(preview.team.name)} · Participants · {preview.team.members.length}</p>}
          {preview && !preview.code && <div className="mt-3"><PortalLink href="/student/proposals/new">Prepare proposal</PortalLink></div>}
          {preview?.code === "TEAM" && <div className="mt-3"><PortalLink href="/student/team">Check team membership</PortalLink></div>}
        </Card>}
        <Card title="Proposal history">
          {history.length ? <ul className="divide-y divide-border">
            {history.map(attempt => <li key={attempt.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div className="min-w-0 break-words">
                <PortalLink href={`/student/proposals/${attempt.id}`}>{attempt.title}</PortalLink>
                <p className="text-sm text-muted">{formatDhakaDateTime(attempt.submittedAt)} · {attempt.researchCellName}</p>
              </div>
              <ProposalStatus status={attempt.status} />
            </li>)}
          </ul> : <EmptyState title="No earlier proposals">Previous submissions you participated in will appear here.</EmptyState>}
        </Card>
      </div>
    </DashboardShell>
  );
}

export default function Page() {
  return <Suspense fallback={<DashboardLoading />}><Content /></Suspense>;
}
