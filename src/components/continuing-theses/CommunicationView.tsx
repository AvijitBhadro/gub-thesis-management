import { formatDateTime, teamReference } from "@/lib/format";
import { notFound } from "next/navigation";
import { sendMessage } from "@/actions/thesis-communication";
import { DashboardShell } from "@/components/auth/DashboardShell";
import { authInputClass } from "@/components/auth/form-styles";
import { AcademicForm } from "@/components/continuing-theses/AcademicForm";
import { PortalLink } from "@/components/research-cells/Details";
import { Card, EmptyState } from "@/components/student/ui";
import { SEMESTER_LABELS } from "@/lib/academic-periods/schedule";
import type { SessionUser } from "@/lib/auth/session";
import { readThesisCommunication } from "@/lib/continuing-theses/communication";

type Params = Record<string, string | string[] | undefined>;
const identifier = (value: Params[string]) => typeof value === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(value) ? value : undefined;

export async function CommunicationView({ user, params }: { user: SessionUser; params: Params }) {
  const base = user.role === "STUDENT" ? "/student/communication" : "/faculty/supervision/communication";
  const thesisId = identifier(params.thesis), conversationId = identifier(params.conversation), before = identifier(params.before);
  if ((params.thesis !== undefined && !thesisId) || (params.conversation !== undefined && !conversationId) ||
      (params.before !== undefined && !before) || (thesisId && conversationId)) notFound();
  const data = await readThesisCommunication(user, { thesisId, conversationId, before });
  if (!data) notFound();
  const link = (query: Record<string, string>) => `${base}?${new URLSearchParams(query)}`;
  const { thread } = data;
  const focus: Record<string, string> = conversationId ? { conversation: conversationId } : data.selectedThesisId ? { thesis: data.selectedThesisId } : {};
  return <DashboardShell name={user.name} role={user.role} heading="Communication">
    <div className="mt-6 space-y-5">
      {data.current.length > 1 && <Card title="Current teams">
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">{data.current.map(team => <li key={team.id}>
          <PortalLink href={link({ thesis: team.id })}>{teamReference(team.team)}</PortalLink>
        </li>)}</ul>
      </Card>}
      {thread ? <Card title={thread.period ? `${teamReference(thread.team)} · ${SEMESTER_LABELS[thread.period.semester]} ${thread.period.academicYear}` : teamReference(thread.team)}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 text-sm">
            {thread.period && <p className="text-muted">All times in Asia/Dhaka. Refresh to check for new messages.</p> }
            {thread.supervisor && <p>Assigned supervisor {thread.supervisor}</p>}
            {!thread.target && <p className="font-medium">{thread.period ? "Read-only conversation" : "Messaging is unavailable until an eligible academic period is current."}</p>}
          </div>
          <form method="get" action={base}>
            {Object.entries(focus).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
            <button type="submit" className="text-sm font-medium text-brand underline underline-offset-4">Refresh messages</button>
          </form>
        </div>
        {thread.older && <p className="mt-4 text-sm"><PortalLink href={link({ ...focus, before: thread.older })}>Load older messages</PortalLink></p>}
        {before && <p className="mt-4 text-sm"><PortalLink href={link(focus)}>Return to latest messages</PortalLink></p>}
        {thread.messages.length > 0 ? <ol aria-label="Messages" className="mt-3 divide-y divide-border">
          {thread.messages.map(row => <li key={row.id} className="py-3 text-sm">
            <div className="flex flex-wrap gap-x-3"><span className="break-words font-medium">{row.senderName}</span>
              <time className="text-muted" dateTime={row.sentAt.toISOString()}>{formatDateTime(row.sentAt)}</time></div>
            <p className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{row.body}</p>
          </li>)}
        </ol> : thread.period && <p className="mt-4 text-sm text-muted">No messages to display.</p>}
        {thread.target && !before && <div className="mt-4 border-t border-border pt-4">
          <AcademicForm key={`${thread.target.periodId}/${thread.target.thesisId}/${thread.target.revision}`}
            action={sendMessage.bind(null, thread.target)} submit="Send message">
            <label className="block text-sm">Message
              <textarea className={authInputClass} name="message" placeholder="Write a message" rows={3} required maxLength={2000} />
            </label>
          </AcademicForm>
        </div>}
      </Card> : <EmptyState title="No current conversation">Conversations from your prior participation or supervision appear in your history.</EmptyState>}
      <Card title="Conversation history">
        {data.history.length > 0 ? <ul className="divide-y divide-border">{data.history.map(row => <li key={row.id} className="break-words py-2 text-sm">
          <PortalLink href={link({ conversation: row.id })}>{teamReference(row.thesis.team.name)} · {SEMESTER_LABELS[row.academicPeriod.semester]} {row.academicPeriod.academicYear}</PortalLink>
        </li>)}</ul> : <p className="text-sm text-muted">No previous conversations to display.</p>}
      </Card>
      {conversationId && data.current.length === 1 && <PortalLink href={link({ thesis: data.current[0].id })}>Current team conversation</PortalLink>}
    </div>
  </DashboardShell>;
}
