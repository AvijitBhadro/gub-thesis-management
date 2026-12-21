import { ThesisStatus } from "@/components/continuing-theses/ThesisStatus";
import { teamReference } from "@/lib/format";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { saveSemesterOutcome, saveTopic } from "@/actions/continuing-theses";
import { DashboardLoading, DashboardShell } from "@/components/auth/DashboardShell";
import { authInputClass } from "@/components/auth/form-styles";
import { AcademicForm } from "@/components/continuing-theses/AcademicForm";
import { OutcomeHistory } from "@/components/continuing-theses/OutcomeHistory";
import { TransferList } from "@/components/continuing-theses/TransferCases";
import { Facts, PortalLink } from "@/components/research-cells/Details";
import { Card } from "@/components/student/ui";
import { formatDhakaDateTime, SEMESTER_LABELS } from "@/lib/academic-periods/schedule";
import { requireRole } from "@/lib/auth/dal";
import { getOutcomePeriod, getSupervisedThesis } from "@/lib/continuing-theses/queries";
import { currentStage, outcomeWindow, STAGE_LABELS } from "@/lib/continuing-theses/stages";
import { listSupervisorTransfers } from "@/lib/continuing-theses/transfer-queries";

export const metadata = { title: "Supervised thesis" };

async function Content({ params }: PageProps<"/faculty/supervision/[id]">) {
  const user = await requireRole("FACULTY");
  const { id } = await params;
  const [thesis, period] = await Promise.all([getSupervisedThesis(user.id, id), getOutcomePeriod()]);
  if (!thesis) notFound();
  const transfers = await listSupervisorTransfers(user.id, id);
  const current = thesis.topicRevisions[0] ?? { title: thesis.title, description: thesis.proposal.problemStatement, revision: 0 };
  const latestOutcome = thesis.semesterOutcomes[0];
  const stage = currentStage(latestOutcome);
  const window = outcomeWindow(period, thesis.proposal, latestOutcome?.academicPeriod);
  return <DashboardShell name={user.name} role={user.role} heading="Supervised thesis">
    <div className="mt-6 space-y-5">
      <nav className="flex flex-wrap gap-4" aria-label="Supervision">
        <a className="portal-link" href="#progress">Semester outcomes</a>
        {!thesis.endedAt && <a className="portal-link" href="#topic">Revise topic</a>}
        <a className="portal-link" href="#transfers">Transfers</a>
        <PortalLink href={thesis.endedAt ? "/faculty/supervision/communication" : `/faculty/supervision/communication?thesis=${id}`}>Communication</PortalLink>
      </nav>
      <Card title={current.title} badge={<ThesisStatus reason={thesis.endReason} />}>
        <Facts items={[
          ["Team", teamReference(thesis.team.name)],
          ["Initial academic period", `${SEMESTER_LABELS[thesis.proposal.semester]} ${thesis.proposal.academicYear}`],
          ["Research cell at submission", thesis.proposal.researchCellName],
          [thesis.endedAt ? "Supervisor at completion" : "Current supervisor", thesis.supervisorName],
          ["Allocated", formatDhakaDateTime(thesis.allocatedAt)],
        ]} />
        <h3 className="mt-4 font-medium">Research description</h3>
        <p className="whitespace-pre-wrap break-words text-sm">{current.description}</p>
      </Card>
      <div id="progress" className="scroll-mt-24"><Card title="Thesis progression">
        <Facts items={[
          [thesis.endedAt ? "Final stage" : "Current stage", STAGE_LABELS[stage]],
          ["Current academic period", period ? `${SEMESTER_LABELS[period.semester]} ${period.academicYear}` : "None published"],
        ]} />
        {thesis.endedAt ? <p className="mt-3 text-sm">Completed {formatDhakaDateTime(thesis.endedAt)}.</p> :
          !period || window === "NO_PERIOD" ? <p className="mt-3 text-sm">Awaiting an eligible published academic period.</p> :
          window === "WAIT" ? <p className="mt-3 text-sm">Awaiting a subsequent academic period. The latest eligible semester already has a final outcome.</p> :
          <div className="mt-4">
            <AcademicForm key={`${period.id}/${thesis.managementRevision}`} action={saveSemesterOutcome.bind(null, {
              thesisId: id, periodId: period.id, stage, revision: thesis.managementRevision,
            })} tone="decision" submit="Record semester outcome">
              {stage === "B" && <p className="text-sm">Thesis B includes progress defense.</p>}
              {stage === "C" && <p className="text-sm">Thesis C includes final defense. A Passed outcome completes this thesis and closes the team memberships.</p>}
              <label className="block">Outcome<select className={authInputClass} name="outcome" required defaultValue="">
                <option value="" disabled>Choose an outcome</option><option value="PASSED">Passed</option><option value="NOT_PASSED">Not Passed</option>
              </select></label>
              <label className="block">Academic remarks (optional)<textarea className={authInputClass} name="remarks" rows={3} maxLength={2000} /></label>
              <label className="flex gap-2 text-sm"><input name="confirm" type="checkbox" value="yes" required />I confirm this outcome is final{stage === "C" ? " and that passing completes the thesis" : ""}.</label>
            </AcademicForm>
          </div>}
        <h3 className="mt-5 font-medium">Semester outcomes</h3>
        <OutcomeHistory outcomes={thesis.semesterOutcomes} />
      </Card></div>
      {!thesis.endedAt && <Card title="Current participants">
        <ul className="space-y-2 text-sm">
          {thesis.participants.map(participant => <li key={participant.id} className="break-words">
            {participant.student.user.name} · {participant.membership.role === "LEADER" ? "Leader" : "Member"}
          </li>)}
        </ul>
      </Card>}
      <Card title="Initial proposal context">
        <Facts items={[
          ["Submitted title", thesis.proposal.title],
          ["Original preference", thesis.proposal.preferredFacultyName],
          ["Initially allocated supervisor", thesis.initialSupervisorName],
        ]} />
        <h3 className="mt-4 font-medium">Submitted problem statement</h3>
        <p className="whitespace-pre-wrap break-words text-sm">{thesis.proposal.problemStatement}</p>
        <h3 className="mt-4 font-medium">Submitted motivation</h3>
        <p className="whitespace-pre-wrap break-words text-sm">{thesis.proposal.motivation}</p>
      </Card>
      {!thesis.endedAt && <div id="topic" className="scroll-mt-24"><Card title="Revise research topic">
        <AcademicForm key={current.revision} action={saveTopic.bind(null, id, current.revision)} submit="Save topic revision">
          <label className="block">Research title
            <input className={authInputClass} name="title" defaultValue={current.title} required minLength={5} maxLength={160} />
          </label>
          <label className="block">Research description
            <textarea className={authInputClass} name="description" defaultValue={current.description} required maxLength={5000} rows={4} />
          </label>
          <label className="block">Reason for change
            <textarea className={authInputClass} name="reason" required maxLength={2000} rows={3} />
          </label>
          <label className="flex gap-2 text-sm"><input name="confirm" type="checkbox" value="yes" required />The team and I discussed and agreed to the change offline.</label>
        </AcademicForm>
      </Card></div>}
      {thesis.topicRevisions.length > 0 && <Card title="Topic revision history">
        <ol className="divide-y divide-border">{thesis.topicRevisions.map(revision => <li key={revision.revision} className="space-y-1 py-3 text-sm">
          <p className="font-medium break-words">{revision.title}</p>
          <p className="text-muted">Revision {revision.revision} · {revision.supervisorName} · {formatDhakaDateTime(revision.revisedAt)}</p>
          <p className="whitespace-pre-wrap break-words">{revision.description}</p>
          <p className="whitespace-pre-wrap break-words">{revision.reason}</p>
        </li>)}</ol>
      </Card>}
      <div id="transfers" className="scroll-mt-24"><Card title="Membership transfer cases">
        <TransferList cases={transfers} base="/faculty/supervision/transfers" />
      </Card></div>
    </div>
  </DashboardShell>;
}

export default function Page(props: PageProps<"/faculty/supervision/[id]">) {
  return <Suspense fallback={<DashboardLoading />}><Content {...props} /></Suspense>;
}
