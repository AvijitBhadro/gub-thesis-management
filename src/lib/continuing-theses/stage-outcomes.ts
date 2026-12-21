import "server-only";

import type { ThesisOutcome, ThesisStage } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { TEAM_CAPACITY } from "@/lib/student-teams/operations";
import { academicText, claimAcademicWrite, requireAcademic } from "./academic-write";
import { awaitingPeriod, currentStage, periodOrder, periodSelect, semesterOutcomes } from "./stages";

export async function recordSemesterOutcome(userId: string,
  target: { thesisId: string; periodId: string; stage: ThesisStage; revision: number },
  input: { outcome: ThesisOutcome; remarks: string; confirmed: boolean }) {
  requireAcademic(input.confirmed, "Confirm that the semester outcome is final.");
  requireAcademic(input.outcome === "PASSED" || input.outcome === "NOT_PASSED", "Choose Passed or Not Passed.");
  const remarks = input.remarks.trim() ? academicText(input.remarks, "academic remarks", 2000) : null;
  return prisma.$transaction(async tx => {
    await claimAcademicWrite(tx, userId, "FACULTY");
    const thesis = await tx.continuingThesis.findFirst({
      where: { id: target.thesisId, endedAt: null, supervisor: { userId } },
      select: {
        id: true, teamId: true, supervisorId: true, managementRevision: true, allocatedAt: true,
        supervisor: { select: { user: { select: { name: true } } } },
        proposal: { select: { status: true, academicPeriod: { select: periodSelect } } },
        team: { select: { status: true, academicPeriodId: true, members: { where: { status: "ACTIVE" }, select: { id: true } } } },
        participants: { where: { endedAt: null }, select: {
          id: true, studentId: true, startedAt: true,
          membership: { select: { id: true, groupId: true, studentId: true, role: true, status: true, joinedAt: true, leftAt: true } },
        } },
        semesterOutcomes: { ...semesterOutcomes, take: 1 },
      },
    });
    requireAcademic(thesis, "This ongoing thesis is unavailable to the assigned supervisor.");
    const period = await tx.academicPeriod.findFirst({ where: { status: "CURRENT" }, select: periodSelect });
    requireAcademic(period && period.id === target.periodId, "The current academic period changed. Reload before recording an outcome.");
    requireAcademic(periodOrder(period) >= periodOrder(thesis.proposal.academicPeriod), "The current period precedes the original allocation period.");
    const latest = thesis.semesterOutcomes[0];
    requireAcademic(!awaitingPeriod(period, latest?.academicPeriod), "Wait for a subsequent academic period before recording another outcome.");
    const stage = currentStage(latest);
    requireAcademic(stage === target.stage && thesis.managementRevision === target.revision,
      "This thesis changed. Reload to review the current stage and roster.");
    const at = new Date();
    requireAcademic(thesis.allocatedAt <= at && (!latest || latest.recordedAt < at), "The previous academic record is ahead of the system clock.");

    const roster = thesis.participants;
    const active = new Set(thesis.team.members.map(row => row.id));
    requireAcademic(thesis.team.status !== "DISBANDED" && thesis.proposal.status === "APPROVED" &&
      thesis.team.academicPeriodId === thesis.proposal.academicPeriod.id && roster.length >= 1 && roster.length <= TEAM_CAPACITY &&
      roster.length === active.size && roster.filter(row => row.membership.role === "LEADER").length === 1 &&
      roster.every(({ membership, studentId, startedAt }) => active.has(membership.id) && membership.groupId === thesis.teamId &&
        membership.studentId === studentId && membership.status === "ACTIVE" && !membership.leftAt &&
        membership.joinedAt <= startedAt && startedAt <= at), "The active team and academic roster do not match.");

    const completed = stage === "C" && input.outcome === "PASSED";
    await tx.thesisSemesterOutcome.create({ data: {
      thesisId: thesis.id, academicPeriodId: period.id, stage, outcome: input.outcome,
      supervisorId: thesis.supervisorId, supervisorName: thesis.supervisor.user.name, recordedAt: at, remarks,
    } });
    if (completed) {
      await tx.continuingThesisParticipant.updateMany({ where: { id: { in: roster.map(row => row.id) } },
        data: { endedAt: at, endReason: "COMPLETED" } });
      await tx.groupMember.updateMany({ where: { id: { in: [...active] } }, data: { leftAt: at, status: "LEFT" } });
      await tx.teamInvitation.updateMany({ where: { groupId: thesis.teamId, status: "PENDING" }, data: { status: "CANCELLED", resolvedAt: at } });
      await tx.thesisGroup.update({ where: { id: thesis.teamId }, data: { status: "DISBANDED" } });
    }
    // Stale cases remain available as history. K's existing revision and ending checks block execution.
    await tx.continuingThesis.update({ where: { id: thesis.id, managementRevision: target.revision, endedAt: null },
      data: { managementRevision: { increment: 1 }, ...(completed ? { endedAt: at, endReason: "COMPLETED" } : {}) } });
    return { completed };
  }, { timeout: 10000 });
}
