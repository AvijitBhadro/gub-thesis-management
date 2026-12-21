import Link from "next/link";
import { Facts, PortalLink } from "@/components/research-cells/Details";
import { formatDhakaDateTime } from "@/lib/academic-periods/schedule";
import { proposalMessages } from "@/lib/proposals/operations";
import { AcademicPeriodCard } from "./AcademicPeriodCard";
import { ProposalStatus } from "./ProposalSummary";
import { ThesisProgress } from "./ThesisProgress";
import { formatAcademicPeriodName, teamReference } from "@/lib/format";
import type {
  GroupCompletion,
  StudentDashboardData,
} from "@/lib/students/dashboard";
import { APPLICATION_STATUS, Card, EmptyState, linkButtonClass, StatusBadge, type Tone } from "./ui";

const COMPLETION: Record<GroupCompletion, { label: string; tone: Tone }> = {
  MANAGED: { label: "Student-managed team", tone: "neutral" },
  COMPLETE: { label: "Complete", tone: "good" },
  NEEDS_MEMBERS: { label: "Incomplete", tone: "warning" },
  NEEDS_REVIEW: { label: "Needs review", tone: "warning" },
};

const ELIGIBILITY_LABELS = {
  eligible: "Eligible for thesis",
  ineligible: "Not yet eligible",
  incomplete: "Incomplete profile",
  unavailable: "Eligibility unavailable",
};

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="inset">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function AcademicCard({ data }: { data: StudentDashboardData }) {
  const { eligibility } = data;
  const { credits: progress, cgpaMinimum, belowCgpa } = eligibility;
  return (
    <Card
      title="Academic standing"
      badge={
        <StatusBadge
          label={data.hold && eligibility.status === "eligible" ? "Academic criteria met" : ELIGIBILITY_LABELS[eligibility.status]}
          tone={eligibility.status === "eligible" ? "good" : "warning"}
        />
      }
    >
      <dl className="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <div className="inset">
          <dt className="text-sm text-muted">Student</dt>
          <dd className="mt-1 font-semibold">{data.name}</dd>
          <dd className="text-sm text-muted">{data.department}</dd>
        </div>
        <Stat label="Student ID" value={data.studentCode} />
        <Stat label="CGPA" value={data.cgpa?.toFixed(2) ?? "Unavailable"} />
        <Stat label="Completed credits" value={data.completedCredits?.toString() ?? "Unavailable"} />
      </dl>

      {progress ? <div className="mt-6">
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span id="credit-progress-label" className="font-medium">
            Progress to {progress.required} credits
          </span>
          <span className="font-semibold tabular-nums">{progress.percent}%</span>
        </div>
        <div
          role="progressbar"
          aria-labelledby="credit-progress-label"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progress.percent}
          aria-valuetext={`${data.completedCredits} of ${progress.required} required credits`}
          className="h-2 overflow-hidden rounded-full bg-border/70"
        >
          <div
            className="h-full rounded-full bg-brand"
            style={{ width: `${progress.percent}%` }}
          />
        </div>
        <p className="mt-3 text-sm text-muted">
          {progress.remaining === 0
            ? `You have met the ${progress.required}-credit thesis requirement.`
            : `You need ${progress.remaining} more ${progress.remaining === 1 ? "credit" : "credits"} to meet the credit requirement.`}
        </p>
      </div> : null}
      {typeof cgpaMinimum === "number" && (
        <p className="mt-3 text-sm text-muted">
          {belowCgpa
            ? `Your CGPA is below the general minimum of ${cgpaMinimum.toFixed(2)}.`
            : `You meet the general CGPA requirement of ${cgpaMinimum.toFixed(2)}.`}
        </p>
      )}
      {eligibility.status === "unavailable" && (
        <p className="mt-6 text-sm text-muted">The thesis eligibility policy is unavailable.</p>
      )}
      {eligibility.status === "incomplete" && (
        <div className="mt-6 space-y-2 text-sm">
          <p className="text-muted">A complete academic profile is required for thesis eligibility.</p>
          <Link href="/student/profile" prefetch={false} className="font-medium text-brand underline underline-offset-4">
            Complete your academic profile
          </Link>
        </div>
      )}
    </Card>
  );
}

function GroupCard({ data }: { data: StudentDashboardData }) {
  const { group } = data;
  if (!group) return null;

  return (
    <Card title={group.completion === "MANAGED" ? "My team" : "Thesis group"} badge={<StatusBadge {...COMPLETION[group.completion]} />}>
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-semibold">{teamReference(group.name)}</p>
        <p className="shrink-0 text-sm text-muted tabular-nums">
          {group.completion === "MANAGED"
            ? (group.memberCount === 1 ? "Solo team" : `${group.memberCount} members`)
            : `${group.memberCount} of ${group.requiredSize} members`}
        </p>
      </div>
      {group.period && <p className="mt-1 text-sm text-muted">{formatAcademicPeriodName(group.period)}</p>}
      <ul className="mt-4 divide-y divide-border">
        {group.members.map((member) => (
          <li key={member.key} className="flex items-center justify-between gap-3 py-2.5">
            <span className="min-w-0 break-words font-medium">
              {member.name}
              {member.isYou ? <span className="font-normal text-muted"> (you)</span> : null}
            </span>
            <span className="shrink-0 text-sm text-muted">
              {member.isLeader ? "Leader" : "Member"}
            </span>
          </li>
        ))}
      </ul>
      <Link href="/student/team" prefetch={false} className="mt-3 inline-block text-sm font-medium text-brand underline">View team</Link>
    </Card>
  );
}

function ApplicationCard({ data }: { data: StudentDashboardData }) {
  const { application, group } = data;
  if (!application) {
    return (
      <Card title="Supervisor application">
        <p className="mb-3 text-sm text-muted">Your group has not submitted a supervisor application.</p>
        <PortalLink href="/student/faculty">Check supervisor requirements</PortalLink>
      </Card>
    );
  }

  return (
    <Card title="Supervisor application" badge={<StatusBadge {...APPLICATION_STATUS[application.status]} />}>
      <dl className="space-y-4">
        <div>
          <dt className="text-sm text-muted">Supervisor</dt>
          <dd className="mt-0.5 font-medium">{application.facultyName}</dd>
        </div>
        <div>
          <dt className="text-sm text-muted">Proposed topic</dt>
          <dd className="mt-0.5 font-medium break-words">
            {application.proposedTopic ?? "Not provided"}
          </dd>
        </div>
        {application.status === "ACCEPTED" ? (
          <div>
            <dt className="text-sm text-muted">Final thesis allocation</dt>
            <dd className="mt-0.5 font-medium">
              {group?.allocationStatus === "ALLOCATED" ? "Allocated" : "Not allocated yet"}
            </dd>
          </div>
        ) : null}
      </dl>
      <Link
        href="/student/applications"
        prefetch={false}
        className="mt-5 inline-block text-sm font-medium text-brand underline underline-offset-2"
      >
        View my applications
      </Link>
    </Card>
  );
}

type DashboardProps = { data: StudentDashboardData };

function ThesisCard({ data: { thesis, period, completed } }: DashboardProps) {
  const record = thesis ?? completed?.completion;
  if (!record) return null;
  return <Card title={thesis ? "Current thesis" : "Completed thesis"}
    badge={<StatusBadge label={thesis ? "Ongoing" : "Completed"} tone="good" />}>
    <p className="mb-4 text-lg font-semibold wrap-anywhere">{record.title}</p>
    <Facts items={thesis ? [
      ["Supervisor", thesis.supervisor], ["Research cell", thesis.cell],
      ["Current period", period ? formatAcademicPeriodName(period) : period === null ? "None published" : "Unavailable"],
      ["Current stage", `Thesis ${thesis.stage}`],
    ] : completed ? [
      ["Supervisor at completion", record.supervisor], ["Completed", formatDhakaDateTime(completed.endedAt)],
      ["Team", completed.team],
    ] : []} />
    <ThesisProgress current={thesis?.stage} outcomes={thesis?.outcomes ?? completed?.outcomes ?? []} />
    {thesis && <p className="text-sm text-muted">
      {thesis.outcomes[0]?.outcome === "NOT_PASSED" && "Last outcome was Not Passed. Your stage is unchanged. "}
      {thesis.window === "CURRENT" ? "Awaiting the supervisor’s semester outcome." : "Awaiting a subsequent eligible academic period."}
    </p>}
    <div className="mt-4 flex flex-wrap items-center gap-4">
      <Link prefetch={false} className={linkButtonClass} href="/student/thesis">{thesis ? "View thesis" : "View results and history"}</Link>
      <PortalLink href="/student/communication">{thesis ? "Team communication" : "Conversation history"}</PortalLink>
    </div>
  </Card>;
}

function ProposalCard({ data: { proposal, readiness } }: DashboardProps) {
  if (proposal) return <Card title="Thesis proposal" badge={<ProposalStatus status={proposal.status} />}>
    <p className="mb-3 text-lg font-semibold wrap-anywhere">{proposal.title}</p>
    <Facts items={[["Research cell", proposal.researchCellName], ["Submitted", formatDhakaDateTime(proposal.submittedAt)]]} />
    <p className="my-4 text-sm text-muted">{proposal.status === "SUBMITTED" ?
      "Your proposal is awaiting review by the Research Cell Head." : "The Research Cell Head has started reviewing your proposal."}</p>
    <PortalLink href={`/student/proposals/${proposal.id}`}>View submitted proposal</PortalLink>
  </Card>;
  return <Card title="Proposal preparation">
    <p className="mb-4 text-sm">{readiness === null ?
      "Your team is ready to prepare a proposal. Choose a research cell and preferred supervisor." :
      readiness ? proposalMessages[readiness] : "Proposal readiness is temporarily unavailable."}</p>
    <div className="flex flex-wrap items-center gap-4">
      {readiness === null && <Link prefetch={false} href="/student/proposals/new" className={linkButtonClass}>Prepare proposal</Link>}
      <PortalLink href="/student/proposals">Readiness and proposal history</PortalLink>
    </div>
  </Card>;
}

function TeamEntry({ data: { eligibility, invitations, formation, hold, withdrawal } }: DashboardProps) {
  const eligible = eligibility.status === "eligible";
  return <Card title={hold ? "Administrator clearance required" : "Team formation"}
    badge={!hold && eligible && <StatusBadge label="Eligible" tone="good" />}>
    {withdrawal && <p className="mb-3 text-sm">
      You withdrew on {formatDhakaDateTime(withdrawal.endedAt)}.
      {withdrawal.clearedAt && ` Clearance recorded on ${formatDhakaDateTime(withdrawal.clearedAt)}.`}
    </p>}
    <p className="mb-4 text-sm">{hold ? "Contact an Administrator before starting new thesis participation." :
      !eligible ? "You need an eligible academic profile to create or join a team." :
      formation === "OPEN" ? "You have no active team. Start a solo team or review invitations from other leaders." :
      "You have no active team. Check the academic schedule and any invitations for available options."}</p>
    <div className="flex flex-wrap items-center gap-4">
      {!hold && <Link prefetch={false} href="/student/team" className={eligible ? linkButtonClass : "portal-link"}>
        {invitations ? `Review invitations (${invitations})` : "View team options"}
      </Link>}
      {withdrawal && <PortalLink href="/student/thesis">Withdrawal and clearance history</PortalLink>}
    </div>
  </Card>;
}

export function StudentDashboardView({ data }: DashboardProps) {
  const { group, thesis, completed, hold, period } = data;
  const academicFirst = !thesis && !completed && !hold && !data.proposal && !data.application && data.eligibility.status !== "eligible";
  return <div className="space-y-5">
    {academicFirst && <AcademicCard data={data} />}
    {group ? <div className="grid items-start gap-5 xl:grid-cols-[1.55fr_1fr]">
      {thesis ? <ThesisCard data={data} /> : hold ? <TeamEntry data={data} /> :
        group.completion === "MANAGED" ? <ProposalCard data={data} /> : <ApplicationCard data={data} />}
      <GroupCard data={data} />
    </div> : completed && !hold ? <ThesisCard data={data} /> : <TeamEntry data={data} />}
    <AcademicPeriodCard period={period} compact={Boolean(thesis || completed || hold)} />
    {!academicFirst && <AcademicCard data={data} />}
  </div>;
}

export function StudentProfileMissing() {
  return (
    <div className="mt-8">
      <EmptyState title="Academic profile not found">
        Contact the department office to have your student record linked.
      </EmptyState>
    </div>
  );
}
