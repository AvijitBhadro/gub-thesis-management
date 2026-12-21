import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { compatibleStages, currentStage, periodSelect, semesterOutcomes } from "./stages";

const activeMembership = { status: "ACTIVE", leftAt: null } as const;
const summary = {
  title: true, supervisorName: true, allocatedAt: true,
  team: { select: { name: true } },
  proposal: { select: { problemStatement: true, researchCellName: true, semester: true, academicYear: true } },
} satisfies Prisma.ContinuingThesisSelect;

const topicHistory = {
  orderBy: { revision: "desc" },
  select: { revision: true, title: true, description: true, revisedAt: true, supervisorName: true },
} satisfies Prisma.ContinuingThesis$topicRevisionsArgs;

const detail = {
  ...summary, initialSupervisorName: true,
  semesterOutcomes, endedAt: true, endReason: true, managementRevision: true,
  topicRevisions: { ...topicHistory, select: { ...topicHistory.select, reason: true } },
  proposal: { select: { ...summary.proposal.select, title: true, preferredFacultyName: true, motivation: true } },
  participants: {
    where: { endedAt: null, membership: activeMembership },
    orderBy: [{ membership: { role: "asc" } }, { startedAt: "asc" }, { id: "asc" }],
    select: { id: true, membership: { select: { id: true, role: true } }, student: { select: { user: { select: { name: true } } } } },
  },
} satisfies Prisma.ContinuingThesisSelect;

export function getSupervisedThesis(userId: string, thesisId: string) {
  return prisma.continuingThesis.findFirst({
    where: { id: thesisId, OR: [{ endedAt: null }, { endReason: "COMPLETED" }], supervisor: { userId, user: { role: "FACULTY", isActive: true } } },
    select: detail,
  });
}

export function getOutcomePeriod() {
  return prisma.academicPeriod.findFirst({ where: { status: "CURRENT" }, select: periodSelect });
}

export function listCompletedSupervision(userId: string) {
  return prisma.continuingThesis.findMany({
    where: { endReason: "COMPLETED", supervisor: { userId, user: { role: "FACULTY", isActive: true } } },
    select: { id: true, endedAt: true, team: { select: { name: true } } }, orderBy: { endedAt: "desc" },
  });
}

export async function getAdminThesis(thesisId: string) {
  const thesis = await prisma.continuingThesis.findUnique({
    where: { id: thesisId }, select: { ...detail, endedAt: true, endReason: true, managementRevision: true, proposal: {
      select: { ...detail.proposal.select, academicPeriodId: true, researchCellId: true },
    } },
  });
  if (!thesis) return null;
  const period = thesis.endedAt ? null : await getOutcomePeriod();
  const destinations = thesis.endedAt ? [] : (await prisma.continuingThesis.findMany({
    where: { id: { not: thesisId }, endedAt: null, proposal: {
      academicPeriodId: thesis.proposal.academicPeriodId, researchCellId: thesis.proposal.researchCellId, status: "APPROVED",
    } },
    select: { id: true, team: { select: { name: true } }, supervisorName: true,
      semesterOutcomes: { ...semesterOutcomes, take: 1 },
      _count: { select: { participants: { where: { endedAt: null } } } } },
    orderBy: { team: { name: "asc" } },
  })).filter(row => compatibleStages(thesis.semesterOutcomes[0], row.semesterOutcomes[0], period));
  return { thesis, destinations };
}

export async function listAdminTheses(search: string, lifecycle: string) {
  const theses = await prisma.continuingThesis.findMany({
    where: {
      endedAt: lifecycle === "all" ? undefined : lifecycle === "ongoing" || lifecycle === "unavailable" ? null : { not: null },
      endReason: lifecycle === "completed" ? "COMPLETED" : lifecycle === "administrative" ? "NO_PARTICIPANTS_AFTER_WITHDRAWAL" : undefined,
      OR: search ? [{ team: { name: { contains: search } } }, { supervisorName: { contains: search } },
        { proposal: { researchCellName: { contains: search } } }] : undefined,
    },
    select: {
      id: true, endedAt: true, endReason: true, team: { select: { name: true } }, supervisorName: true,
      semesterOutcomes: { ...semesterOutcomes, take: 1 },
      supervisor: { select: { user: { select: { isActive: true, role: true } }, researchCells: { select: { researchCellId: true } } } },
      proposal: { select: { academicYear: true, semester: true, researchCellName: true, researchCellId: true } },
    },
    orderBy: [{ allocatedAt: "desc" }, { id: "asc" }],
  });
  return theses.map(({ supervisor, ...thesis }) => ({
    ...thesis, unavailable: !thesis.endedAt && (!supervisor.user.isActive || supervisor.user.role !== "FACULTY" ||
      !supervisor.researchCells.some(row => row.researchCellId === thesis.proposal.researchCellId)),
  })).filter(thesis => lifecycle !== "unavailable" || thesis.unavailable);
}

export async function getCurrentStudentThesis(userId: string) {
  const participation = await prisma.continuingThesisParticipant.findFirst({
    where: {
      endedAt: null, thesis: { endedAt: null },
      student: { userId, user: { role: "STUDENT", isActive: true, studentApprovedAt: { not: null } } },
      membership: { ...activeMembership, student: { userId } },
    },
    select: {
      thesis: { select: { ...summary, teamId: true,
        topicRevisions: topicHistory, semesterOutcomes, participants: {
        where: { endedAt: null, membership: activeMembership }, orderBy: [{ membership: { role: "asc" } }, { id: "asc" }],
        select: { id: true, membership: { select: { role: true } }, student: { select: { user: { select: { name: true } } } } },
      }, reassignments: {
        where: { status: "EXECUTED" }, orderBy: { decidedAt: "desc" },
        select: { id: true, outgoingSupervisorName: true, replacementSupervisorName: true, decidedAt: true },
      } } },
      startedAt: true,
      membership: { select: { groupId: true, role: true } },
    },
  });
  if (!participation || participation.membership.groupId !== participation.thesis.teamId) return null;
  const { title, supervisorName, allocatedAt, team, proposal, topicRevisions, participants, reassignments, semesterOutcomes: outcomes } = participation.thesis;
  return {
    title, supervisorName, allocatedAt, team, proposal, role: participation.membership.role, participants,
    stage: currentStage(outcomes[0]), latestOutcomePeriod: outcomes[0]?.academicPeriod,
    outcomes: outcomes.filter(row => row.recordedAt >= participation.startedAt),
    currentTopic: topicRevisions[0] ?? { title, description: proposal.problemStatement },
    topicHistory: topicRevisions.filter(revision => revision.revisedAt >= participation.startedAt),
    supervisionHistory: reassignments.filter(row => row.decidedAt && row.decidedAt >= participation.startedAt),
  };
}

export async function getStudentThesisHistory(userId: string) {
  const rows = await prisma.continuingThesisParticipant.findMany({
    where: { endedAt: { not: null },
      student: { userId, user: { role: "STUDENT", isActive: true, studentApprovedAt: { not: null } } } },
    orderBy: [{ endedAt: "desc" }, { id: "asc" }], select: { id: true, startedAt: true, endedAt: true, endReason: true,
      thesis: { select: { title: true, supervisorName: true, endReason: true, team: { select: { name: true } }, semesterOutcomes,
        proposal: { select: { researchCellName: true } }, topicRevisions: { ...topicHistory, take: 1 } } } },
  });
  return rows.flatMap(({ id, startedAt, endedAt, endReason, thesis }) => {
    if (!endedAt) return [];
    const completed = endReason === "COMPLETED" && thesis.endReason === "COMPLETED";
    // Successful completion closes participation at the exact time of the final outcome.
    const outcomes = thesis.semesterOutcomes.filter(row => row.recordedAt >= startedAt &&
      (completed ? row.recordedAt <= endedAt : row.recordedAt < endedAt));
    if (!completed && outcomes.length === 0) return [];
    return [{ id, endedAt, endReason, team: thesis.team.name, outcomes, completion: completed ? {
      title: thesis.topicRevisions[0]?.title ?? thesis.title, supervisor: thesis.supervisorName, cell: thesis.proposal.researchCellName,
    } : null }];
  });
}

export function getStudentTransfers(userId: string) {
  return prisma.continuingMembershipChange.findMany({
    where: { student: { userId }, status: "EXECUTED" },
    select: { id: true, resolvedAt: true,
      sourceThesis: { select: { team: { select: { name: true } } } },
      destinationThesis: { select: { team: { select: { name: true } } } } },
    orderBy: { resolvedAt: "desc" },
  });
}
