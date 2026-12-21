import { ThesisStatus } from "@/components/continuing-theses/ThesisStatus";
import { teamReference } from "@/lib/format";
import { Suspense } from "react";
import { DashboardLoading, DashboardShell } from "@/components/auth/DashboardShell";
import { OutcomeHistory } from "@/components/continuing-theses/OutcomeHistory";
import { ThesisProgress } from "@/components/student/ThesisProgress";
import { Facts, PortalLink } from "@/components/research-cells/Details";
import { Card, EmptyState } from "@/components/student/ui";
import { formatDhakaDateTime, SEMESTER_LABELS } from "@/lib/academic-periods/schedule";
import { requireRole } from "@/lib/auth/dal";
import { getCurrentStudentThesis, getOutcomePeriod, getStudentThesisHistory, getStudentTransfers } from "@/lib/continuing-theses/queries";
import { outcomeWindow, STAGE_LABELS } from "@/lib/continuing-theses/stages";
import { getOwnWithdrawalHistory } from "@/lib/continuing-theses/intervention-queries";

export const metadata = { title: "Current thesis" };

async function Content() {
  const user = await requireRole("STUDENT");
  const [thesis, transfers, withdrawals, history, period] = await Promise.all([
    getCurrentStudentThesis(user.id), getStudentTransfers(user.id), getOwnWithdrawalHistory(user.id),
    getStudentThesisHistory(user.id), getOutcomePeriod(),
  ]);
  const window = thesis && outcomeWindow(period, thesis.proposal, thesis.latestOutcomePeriod);
  return <DashboardShell name={user.name} role={user.role} heading="Current thesis">
    <div className="mt-6 space-y-5">
      {withdrawals.hold && <Card title="Administrator clearance required">
        <p className="text-sm">Contact an Administrator before starting new thesis participation. Your existing academic history is available below.</p>
      </Card>}
      {thesis ? <><Card title={thesis.currentTopic.title} badge={<ThesisStatus reason={null} />}>
        <Facts items={[
          ["Team", teamReference(thesis.team.name)],
          ["Your role", thesis.role === "LEADER" ? "Leader" : "Member"],
          ["Current supervisor", thesis.supervisorName],
          ["Research cell at submission", thesis.proposal.researchCellName],
          ["Current stage", STAGE_LABELS[thesis.stage]],
          ["Current academic period", period ? `${SEMESTER_LABELS[period.semester]} ${period.academicYear}` : "None published"],
          ["Initial academic period", `${SEMESTER_LABELS[thesis.proposal.semester]} ${thesis.proposal.academicYear}`],
        ]} />
        <ThesisProgress current={thesis.stage} outcomes={thesis.outcomes} />
        <PortalLink href="/student/communication">Team communication</PortalLink>
        <h3 className="mt-4 font-medium">Research description</h3>
        <p className="whitespace-pre-wrap break-words text-sm">{thesis.currentTopic.description}</p>
      </Card>
      <Card title="Semester outcomes">
        <p className="mb-3 text-sm">{window === "NO_PERIOD" ? "Your supervisor can record an outcome once an eligible academic period is published." :
          window === "WAIT" ? "Your next outcome can be recorded in a later academic period." : "Awaiting the supervisor’s outcome for this semester."}</p>
        <OutcomeHistory outcomes={thesis.outcomes} />
      </Card>
      <Card title="Current participants">
        <ul className="space-y-1 text-sm">{thesis.participants.map(row => <li key={row.id} className="break-words">
          {row.student.user.name} · {row.membership.role === "LEADER" ? "Leader" : "Member"}
        </li>)}</ul>
      </Card>
      {thesis.topicHistory.length > 0 && <Card title="Topic revisions during your participation">
        <ol className="divide-y divide-border">{thesis.topicHistory.map(revision => <li key={revision.revision} className="space-y-1 py-3 text-sm">
          <p className="font-medium break-words">{revision.title}</p>
          <p className="text-muted">{revision.supervisorName} · {formatDhakaDateTime(revision.revisedAt)}</p>
          <p className="whitespace-pre-wrap break-words">{revision.description}</p>
        </li>)}</ol>
      </Card>}
      {thesis.supervisionHistory.length > 0 && <Card title="Supervision changes during your participation">
        <ul className="divide-y divide-border">{thesis.supervisionHistory.map(row => <li key={row.id} className="break-words py-2 text-sm">
          {row.outgoingSupervisorName} to {row.replacementSupervisorName}
          {row.decidedAt && <span className="block text-muted">{formatDhakaDateTime(row.decidedAt)}</span>}
        </li>)}</ul>
      </Card>}</> : !history.some(row => row.completion) && <EmptyState title="No current thesis">Your thesis will appear here after supervisor allocation.</EmptyState>}
      {history.map(row => <Card key={row.id} badge={row.completion && <ThesisStatus reason="COMPLETED" />} title={row.completion ? `Completed thesis · ${row.completion.title}` : `Past participation · ${teamReference(row.team)}`}>
        {row.completion ? <Facts items={[["Team", teamReference(row.team)], ["Research cell at submission", row.completion.cell], ["Supervisor at completion", row.completion.supervisor],
          ["Completed", formatDhakaDateTime(row.endedAt)]]} /> :
          <p className="text-sm text-muted">{row.endReason === "TRANSFERRED" ? "Transferred" : "Withdrew"} {formatDhakaDateTime(row.endedAt)}</p>}
        {row.completion && <ThesisProgress outcomes={row.outcomes} />}
        <h3 className="mt-4 font-medium">Semester outcomes during your participation</h3>
        <OutcomeHistory outcomes={row.outcomes} />
      </Card>)}
      {transfers.length > 0 && <Card title="Your completed transfers">
        <ul className="divide-y divide-border">{transfers.map(change => <li key={change.id} className="break-words py-2 text-sm">
          Moved from {teamReference(change.sourceThesis.team.name)} to {teamReference(change.destinationThesis.team.name)}
          {change.resolvedAt && <span className="block text-muted">{formatDhakaDateTime(change.resolvedAt)}</span>}
        </li>)}</ul>
      </Card>}
      {withdrawals.history.length > 0 && <Card title="Your withdrawal and clearance history">
        <ul className="divide-y divide-border">{withdrawals.history.map(row => <li key={row.id} className="space-y-1 break-words py-3 text-sm">
          <p className="font-medium">{teamReference(row.teamName)} · {row.title}</p>
          {row.endedAt && <p className="text-muted">Withdrawn {formatDhakaDateTime(row.endedAt)}</p>}
          {row.administrativeEnding && <ThesisStatus reason="NO_PARTICIPANTS_AFTER_WITHDRAWAL" />}
          {row.reason && <p className="whitespace-pre-wrap">{row.reason}</p>}
          {row.clearedAt && <p className="whitespace-pre-wrap">Cleared {formatDhakaDateTime(row.clearedAt)} · {row.clearanceReason}</p>}
        </li>)}</ul>
      </Card>}
    </div>
  </DashboardShell>;
}

export default function Page() {
  return <Suspense fallback={<DashboardLoading />}><Content /></Suspense>;
}
