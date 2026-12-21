import "server-only";

import { requireRole } from "@/lib/auth/dal";
import { pendingHeadReassignments } from "@/lib/continuing-theses/intervention-queries";
import { getOutcomePeriod } from "@/lib/continuing-theses/queries";
import { currentStage, outcomeWindow } from "@/lib/continuing-theses/stages";
import { transfersAwaitingDecision } from "@/lib/continuing-theses/transfer-queries";
import { prisma } from "@/lib/prisma";
import { PENDING_PROPOSAL_STATUSES } from "@/lib/proposals/participation";
import { reviewScope } from "./operations";
import { listReviewCells, listSupervision } from "./queries";
import { supervisionWorkloads } from "./workload";

async function reviewQueues(userId: string) {
  const cells = await listReviewCells(userId);
  if (!cells.length) return null;
  const [totals, cases] = await Promise.all([
    prisma.thesisProposal.groupBy({
      by: ["researchCellId", "status"],
      where: { researchCell: reviewScope(userId), status: { in: [...PENDING_PROPOSAL_STATUSES] } },
      _count: { _all: true },
    }),
    pendingHeadReassignments(userId),
  ]);
  return {
    queues: cells.map(cell => {
      const count = (status: typeof PENDING_PROPOSAL_STATUSES[number]) =>
        totals.find(item => item.researchCellId === cell.id && item.status === status)?._count._all ?? 0;
      return { ...cell, submitted: count("SUBMITTED"), reviewing: count("UNDER_REVIEW") };
    }),
    cases: cases.map(row => ({ id: row.id, team: row.thesis.team.name })),
  };
}

async function capacity(userId: string) {
  const faculty = await prisma.faculty.findUnique({
    where: { userId }, select: { id: true, revisedTeamLimit: true },
  });
  if (!faculty) return null;
  const workload = (await supervisionWorkloads(prisma, [faculty.id])).get(faculty.id)!;
  return { assigned: workload.teams.size, limit: faculty.revisedTeamLimit, reconcile: workload.needsReconciliation };
}

export async function getFacultyDashboard() {
  const user = await requireRole("FACULTY");
  const [theses, period, workload, reviews, transfers] = await Promise.all([
    listSupervision(user.id), getOutcomePeriod(), capacity(user.id), reviewQueues(user.id),
    transfersAwaitingDecision(user.id),
  ]);
  const teams = theses.map(thesis => {
    const latest = thesis.semesterOutcomes[0];
    return {
      id: thesis.id, name: thesis.team.name, title: thesis.topicRevisions[0]?.title ?? thesis.title,
      stage: currentStage(latest), window: outcomeWindow(period, thesis.proposal, latest?.academicPeriod),
    };
  });
  return { user, workload, teams, period, reviews, transfers };
}
