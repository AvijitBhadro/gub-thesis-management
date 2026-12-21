import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import type { SessionUser } from "@/lib/auth/session";
import { canAccessPortal } from "@/config/auth";
import { prisma } from "@/lib/prisma";
import { academicText, claimAcademicWrite, requireAcademic } from "./academic-write";
import { periodOrder, periodSelect } from "./stages";

type Tx = Prisma.TransactionClient;
type Actor = Pick<SessionUser, "id" | "role">;
export type ConversationTarget = { thesisId: string; periodId: string; revision: number };
const MESSAGE_PAGE_SIZE = 30;
const unavailable = "This conversation is unavailable. Refresh to check your current team and academic period.";
const portalUser = { id: true, role: true, isActive: true, studentApprovedAt: true, name: true } as const;
const activeMembership = { leftAt: null, status: "ACTIVE" } as const;
const ongoingThesis = { endedAt: null, proposal: { status: "APPROVED" }, team: { status: { not: "DISBANDED" } } } as const;
const currentThesisSelect = {
  id: true, teamId: true, managementRevision: true, supervisorName: true,
  team: { select: { name: true, academicPeriodId: true } },
  proposal: { select: { academicPeriod: { select: periodSelect } } },
} satisfies Prisma.ContinuingThesisSelect;
const conversationSelect = {
  id: true, thesisId: true, academicPeriod: { select: periodSelect },
  thesis: { select: { team: { select: { name: true } } } },
} satisfies Prisma.ThesisConversationSelect;

async function communicationUser(tx: Tx, actor: Actor) {
  if (actor.role === "ADMIN") return null;
  const user = await tx.user.findUnique({ where: { id: actor.id }, select: portalUser });
  return user && user.role === actor.role && canAccessPortal(user) ? user : null;
}

async function currentTheses(tx: Tx, actor: Actor) {
  if (actor.role === "FACULTY") return tx.continuingThesis.findMany({
    where: { ...ongoingThesis, supervisor: { userId: actor.id } }, select: currentThesisSelect, orderBy: [{ team: { name: "asc" } }, { id: "asc" }],
  });
  const current = await tx.continuingThesisParticipant.findFirst({
    where: { endedAt: null, student: { userId: actor.id }, membership: { ...activeMembership, student: { userId: actor.id } }, thesis: ongoingThesis },
    select: { membership: { select: { groupId: true } }, thesis: { select: currentThesisSelect } },
  });
  return current && current.membership.groupId === current.thesis.teamId ? [current.thesis] : [];
}

export async function sendThesisMessage(actor: Actor, target: ConversationTarget, content: string) {
  const body = academicText(content.replace(/\r\n?/g, "\n"), "a message", 2000);
  requireAcademic(!body.includes("\0") && actor.role !== "ADMIN", unavailable);
  return prisma.$transaction(async tx => {
    await claimAcademicWrite(tx, actor.id, actor.role);
    const user = await communicationUser(tx, actor);
    requireAcademic(user, unavailable);
    const period = await tx.academicPeriod.findFirst({ where: { status: "CURRENT", id: target.periodId }, select: periodSelect });
    const thesis = await tx.continuingThesis.findFirst({
      where: { ...ongoingThesis, id: target.thesisId, managementRevision: target.revision },
      select: { ...currentThesisSelect,
        supervisor: { select: { user: { select: portalUser } } },
        participants: { where: { endedAt: null }, select: { studentId: true,
          membership: { select: { id: true, studentId: true, groupId: true, status: true, leftAt: true } },
          student: { select: { user: { select: portalUser } } },
        } },
        team: { select: { ...currentThesisSelect.team.select, members: { where: { status: "ACTIVE" }, select: { id: true } } } },
      },
    });
    requireAcademic(period && thesis && periodOrder(period) >= periodOrder(thesis.proposal.academicPeriod) &&
      thesis.team.academicPeriodId === thesis.proposal.academicPeriod.id, unavailable);
    const roster = new Set(thesis.team.members.map(member => member.id));
    requireAcademic(roster.size > 0 && roster.size === thesis.participants.length && thesis.participants.every(({ membership, studentId }) =>
      roster.has(membership.id) && membership.studentId === studentId && membership.groupId === thesis.teamId &&
      membership.status === "ACTIVE" && !membership.leftAt), unavailable);
    const supervisor = thesis.supervisor.user;
    const recipients = [
      ...(supervisor.role === "FACULTY" && canAccessPortal(supervisor) ? [supervisor.id] : []),
      ...thesis.participants.flatMap(({ student: { user: member } }) => member.role === "STUDENT" && canAccessPortal(member) ? [member.id] : []),
    ];
    requireAcademic(recipients.includes(user.id), unavailable);

    const conversation = await tx.thesisConversation.upsert({
      where: { thesisId_academicPeriodId: { thesisId: thesis.id, academicPeriodId: period.id } },
      create: { thesisId: thesis.id, academicPeriodId: period.id }, update: {}, select: { id: true },
    });
    return tx.thesisMessage.create({ data: {
      conversationId: conversation.id, senderId: user.id, senderName: user.name, body, sentAt: new Date(),
      audience: { createMany: { data: recipients.map(userId => ({ userId })) } },
    }, select: { id: true } });
  }, { timeout: 10000 });
}

async function visibleMessages(tx: Tx, userId: string, conversationId: string, before?: string) {
  const visible = { conversationId, audience: { some: { userId } } } satisfies Prisma.ThesisMessageWhereInput;
  const pivot = before ? await tx.thesisMessage.findFirst({ where: { ...visible, id: before }, select: { id: true, sentAt: true } }) : null;
  if (before && !pivot) return null;
  const rows = await tx.thesisMessage.findMany({
    where: { ...visible, OR: pivot ? [{ sentAt: { lt: pivot.sentAt } }, { sentAt: pivot.sentAt, id: { lt: pivot.id } }] : undefined },
    orderBy: [{ sentAt: "desc" }, { id: "desc" }], take: MESSAGE_PAGE_SIZE + 1,
    select: { id: true, senderName: true, body: true, sentAt: true },
  });
  const messages = rows.slice(0, MESSAGE_PAGE_SIZE).reverse();
  return { messages, older: rows.length > MESSAGE_PAGE_SIZE ? messages[0].id : undefined };
}

export function readThesisCommunication(actor: Actor, selection: { thesisId?: string; conversationId?: string; before?: string } = {}) {
  return prisma.$transaction(async tx => {
    if (!await communicationUser(tx, actor)) return null;
    const current = await currentTheses(tx, actor);
    const period = await tx.academicPeriod.findFirst({ where: { status: "CURRENT" }, select: periodSelect });
    const history = await tx.thesisConversation.findMany({
      where: { messages: { some: { audience: { some: { userId: actor.id } } } } }, select: conversationSelect,
      orderBy: [{ academicPeriod: { academicYear: "desc" } }, { academicPeriod: { semester: "desc" } }, { id: "asc" }],
    });
    const saved = selection.conversationId ? history.find(row => row.id === selection.conversationId) : undefined;
    if (selection.conversationId && !saved) return null;
    const active = saved ? current.find(row => row.id === saved.thesisId && saved.academicPeriod.id === period?.id) :
      selection.thesisId ? current.find(row => row.id === selection.thesisId) : current[0];
    if (selection.thesisId && !active) return null;
    const target = active && period && periodOrder(period) >= periodOrder(active.proposal.academicPeriod) ?
      { thesisId: active.id, periodId: period.id, revision: active.managementRevision } : null;
    const conversation = saved ?? (target ? await tx.thesisConversation.findUnique({
      where: { thesisId_academicPeriodId: { thesisId: target.thesisId, academicPeriodId: target.periodId } }, select: conversationSelect,
    }) : null);
    if (selection.before && !conversation) return null;
    const page = conversation ? await visibleMessages(tx, actor.id, conversation.id, selection.before) : { messages: [], older: undefined };
    if (!page) return null;
    const thread = saved || active ? {
      team: saved?.thesis.team.name ?? active!.team.name,
      supervisor: active?.supervisorName,
      period: saved?.academicPeriod ?? (target ? period : null), target, ...page,
    } : null;
    return {
      current: current.map(row => ({ id: row.id, team: row.team.name })),
      history: history.filter(row => row.academicPeriod.id !== period?.id || !current.some(item => item.id === row.thesisId))
        .sort((a, b) => periodOrder(b.academicPeriod) - periodOrder(a.academicPeriod)),
      selectedThesisId: active?.id, thread,
    };
  });
}
