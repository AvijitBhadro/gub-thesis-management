import { teamReference } from "@/lib/format";
import { Facts, PortalLink } from "@/components/research-cells/Details";
import { Card, EmptyState } from "@/components/student/ui";
import { formatDhakaDateTime } from "@/lib/academic-periods/schedule";
import { transferStatus, type listAdminTransfers, type getTransferCase } from "@/lib/continuing-theses/transfer-queries";

const sides = { SOURCE: "Source", DESTINATION: "Destination", BOTH: "Both teams" } as const;
type Transfer = Awaited<ReturnType<typeof listAdminTransfers>>[number];
type Detail = NonNullable<Awaited<ReturnType<typeof getTransferCase>>>;

function decisionLabel(status: ReturnType<typeof transferStatus>) {
  if (status === "Ready") return "Approved by supervisors · Awaiting Administrator execution";
  if (status === "Pending") return "Awaiting supervisor approval";
  if (status === "Stale") return "Case changed · Administrator review required";
  return status;
}

export function TransferList({ cases, base }: { cases: Transfer[]; base: string }) {
  return cases.length ? <ul className="divide-y divide-border">
    {cases.map(change => <li key={change.id} className="space-y-1 py-3 text-sm">
      <PortalLink href={`${base}/${change.id}`}>{change.student.user.name} · {teamReference(change.sourceThesis.team.name)} to {teamReference(change.destinationThesis.team.name)}</PortalLink>
      <p className="text-muted">{decisionLabel(transferStatus(change))} · {formatDhakaDateTime(change.initiatedAt)}</p>
    </li>)}
  </ul> : <EmptyState title="No matching transfer cases">Transfer cases will appear here when submitted.</EmptyState>;
}

export function TransferDetails({ change }: { change: Detail }) {
  return <>
    <Card title={change.student.user.name}>
      <Facts items={[
        ["Status", decisionLabel(change.displayStatus)], ["Submitted", formatDhakaDateTime(change.initiatedAt)],
        ["Source team", teamReference(change.sourceThesis.team.name)], ["Destination team", teamReference(change.destinationThesis.team.name)],
        ["Proposed source leader", change.replacementLeader?.student.user.name ?? "No change"],
        ["Submitted by", change.initiatedBy.name],
        ...(change.resolvedAt && change.resolvedBy ? [
          ["Resolved by", change.resolvedBy.name], ["Resolved", formatDhakaDateTime(change.resolvedAt)],
        ] as [string, string][] : []),
      ]} />
      <h3 className="mt-4 text-sm font-medium">Transfer reason</h3>
      <p className="whitespace-pre-wrap break-words text-sm">{change.reason}</p>
      {change.blocker && <p role="status" className="mt-3 text-sm text-danger">{change.blocker}</p>}
      {change.cancellationReason && <p className="mt-3 whitespace-pre-wrap break-words text-sm">Cancellation reason: {change.cancellationReason}</p>}
    </Card>
    <Card title="Supervisor decisions">
      <ul className="divide-y divide-border">
        {change.decisions.map(row => <li key={row.supervisorId} className="space-y-1 py-2 text-sm">
          <p>{sides[row.side]} · {row.supervisor.user.name} · {row.status === "PENDING" ? "No decision recorded" : row.status.toLowerCase()}</p>
          {row.decidedAt && <p className="text-muted">{formatDhakaDateTime(row.decidedAt)}</p>}
          {row.feedback && <p className="whitespace-pre-wrap break-words">{row.feedback}</p>}
        </li>)}
      </ul>
    </Card>
  </>;
}
