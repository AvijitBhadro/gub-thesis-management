import "server-only";

import { ACADEMIC_RULES, ACTIVE_APPLICATION_STATUSES } from "@/config/academic";
import type {
  AllocationStatus,
  ApplicationStatus,
} from "@/generated/prisma/enums";
import { getCurrentAcademicPeriod } from "@/lib/academic-periods/periods";
import { getActivityWindowState } from "@/lib/academic-periods/schedule";
import { getCurrentStudentThesis, getStudentThesisHistory } from "@/lib/continuing-theses/queries";
import { outcomeWindow } from "@/lib/continuing-theses/stages";
import { proposalOperations } from "@/lib/proposals/operations";
import { PENDING_PROPOSAL_STATUSES } from "@/lib/proposals/participation";
import { latestWithdrawal, withdrawalHold } from "@/lib/withdrawal-restrictions";
import { requireRole } from "@/lib/auth/dal";
import { evaluateAcademicEligibility, type AcademicProfile, type EligibilityPolicy } from "@/lib/eligibility";
import { readEligibilityPolicy } from "@/lib/eligibility-policy";
import { prisma } from "@/lib/prisma";

export type GroupCompletion = "COMPLETE" | "NEEDS_MEMBERS" | "NEEDS_REVIEW" | "MANAGED";

type Standing = AcademicProfile & {
  name: string;
  studentCode: string;
  eligibility: ReturnType<typeof evaluateAcademicEligibility>;
  group: {
    name: string;
    memberCount: number;
    requiredSize: number;
    period: { semester: string; academicYear: number } | null;
    completion: GroupCompletion;
    allocationStatus: AllocationStatus;
    members: { key: string; name: string; isLeader: boolean; isYou: boolean }[];
  } | null;
  application: {
    status: ApplicationStatus;
    proposedTopic: string | null;
    facultyName: string;
  } | null;
};

function getCompletion(members: AcademicProfile[], policy: EligibilityPolicy | null): GroupCompletion {
  const { requiredGroupSize } = ACADEMIC_RULES;
  if (members.length < requiredGroupSize) return "NEEDS_MEMBERS";
  if (members.length > requiredGroupSize) return "NEEDS_REVIEW";
  return members.every((member) => evaluateAcademicEligibility(member, policy).status === "eligible")
    ? "COMPLETE"
    : "NEEDS_REVIEW";
}

// Takes no student ID: the record always comes from the verified session.
export async function getStudentDashboard() {
  const user = await requireRole("STUDENT");

  const student = await prisma.student.findUnique({
    where: { userId: user.id },
    select: {
      id: true,
      studentCode: true,
      department: true,
      cgpa: true,
      completedCredits: true,
      continuingParticipation: latestWithdrawal,
      _count: { select: { receivedTeamInvitations: { where: { status: "PENDING" } } } },
      memberships: {
        where: { status: "ACTIVE", group: { status: { not: "DISBANDED" } } },
        take: 1,
        select: {
          group: {
            select: {
              id: true,
              name: true,
              academicPeriodId: true,
              allocationStatus: true,
              members: {
                where: { status: "ACTIVE" },
                orderBy: [{ role: "asc" }, { joinedAt: "asc" }, { id: "asc" }],
                select: {
                  id: true,
                  role: true,
                  studentId: true,
                  student: {
                    select: {
                      completedCredits: true,
                      department: true,
                      cgpa: true,
                      user: { select: { name: true } },
                    },
                  },
                },
              },
              applications: {
                orderBy: { submittedAt: "desc" },
                select: {
                  status: true,
                  proposedTopic: true,
                  faculty: { select: { user: { select: { name: true } } } },
                },
              },
            },
          },
        },
      },
    },
  });
  if (!student) return null;

  const group = student.memberships[0]?.group ?? null;
  // Schedule availability must not prevent the dashboard from showing the roster.
  const [policy, period, thesis, history, teamPeriod] = await Promise.all([
    readEligibilityPolicy(prisma),
    getCurrentAcademicPeriod().catch(() => undefined),
    group?.academicPeriodId ? getCurrentStudentThesis(user.id) : null,
    group ? [] : getStudentThesisHistory(user.id),
    group?.academicPeriodId
      ? prisma.academicPeriod.findUnique({
        where: { id: group.academicPeriodId },
        select: { semester: true, academicYear: true },
      }).catch(() => null)
      : null,
  ]);

  const withdrawal = student.continuingParticipation[0];
  const hold = Boolean(withdrawalHold(student.id, student.continuingParticipation));
  const completed = history.find(row => row.completion && (!withdrawal?.endedAt || row.endedAt > withdrawal.endedAt));
  const managed = group?.academicPeriodId && !thesis && !hold;
  const proposal = managed ? await prisma.thesisProposal.findFirst({
    where: { teamId: group.id, participants: { some: { studentId: student.id, releasedAt: null } },
      status: { in: [...PENDING_PROPOSAL_STATUSES] } },
    select: { id: true, title: true, status: true, researchCellName: true, submittedAt: true },
  }) : null;
  const preview = managed && !proposal && period !== undefined ? await proposalOperations.preview(user.id) : null;
  // Prefer the active application. Otherwise show the most recent outcome.
  const application = group
    ? (group.applications.find((a) =>
        ACTIVE_APPLICATION_STATUSES.includes(a.status),
      ) ?? group.applications[0] ?? null)
    : null;

  // Return a narrow object so other members' academic data stays on the server.
  const standing: Standing = {
    name: user.name,
    studentCode: student.studentCode,
    department: student.department,
    cgpa: student.cgpa,
    completedCredits: student.completedCredits,
    eligibility: evaluateAcademicEligibility(student, policy),
    group: group && {
      name: group.name,
      memberCount: group.members.length,
      requiredSize: ACADEMIC_RULES.requiredGroupSize,
      period: teamPeriod,
      completion: group.academicPeriodId ? "MANAGED" : getCompletion(group.members.map((m) => m.student), policy),
      allocationStatus: group.allocationStatus,
      members: group.members.map((m) => ({
        key: m.id,
        name: m.student.user.name,
        isLeader: m.role === "LEADER",
        isYou: m.studentId === student.id,
      })),
    },
    application: application && {
      status: application.status,
      proposedTopic: application.proposedTopic,
      facultyName: application.faculty.user.name,
    },
  };

  return {
    ...standing, period, proposal, hold, completed,
    withdrawal: withdrawal?.endedAt && { endedAt: withdrawal.endedAt, clearedAt: withdrawal.clearance?.clearedAt },
    invitations: student._count.receivedTeamInvitations,
    formation: period && getActivityWindowState(period.teamFormationOpensAt, period.teamFormationClosesAt, new Date()),
    readiness: preview?.code,
    thesis: thesis && {
      title: thesis.currentTopic.title, supervisor: thesis.supervisorName, cell: thesis.proposal.researchCellName,
      stage: thesis.stage, outcomes: thesis.outcomes,
      window: outcomeWindow(period, thesis.proposal, thesis.latestOutcomePeriod),
    },
  };
}

export type StudentDashboardData = NonNullable<Awaited<ReturnType<typeof getStudentDashboard>>>;
