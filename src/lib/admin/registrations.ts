import "server-only";

import { requireRole } from "@/lib/auth/dal";
import { prisma } from "@/lib/prisma";
import { latestWithdrawal, qualifyingWithdrawal, withdrawalHold } from "@/lib/withdrawal-restrictions";

const registeredStudents = { role: "STUDENT", student: { isNot: null } } as const;

export async function getStudentRegistrations() {
  const admin = await requireRole("ADMIN");
  const [total, pending] = await prisma.$transaction([
    prisma.user.count({ where: registeredStudents }),
    prisma.user.findMany({
      where: { ...registeredStudents, studentApprovedAt: null },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        name: true,
        email: true,
        createdAt: true,
        student: { select: { studentCode: true, phone: true } },
      },
    }),
  ]);

  return { adminName: admin.name, total, approved: total - pending.length, pending };
}

export type PendingRegistration = Awaited<ReturnType<typeof getStudentRegistrations>>["pending"][number];


export async function getAdminDashboard() {
  const admin = await requireRole("ADMIN");
  const [students, pending, faculty, cells, ongoing, transfers, reassignments, withdrawals] = await prisma.$transaction([
    prisma.user.count({ where: registeredStudents }),
    prisma.user.count({ where: { ...registeredStudents, studentApprovedAt: null } }),
    prisma.faculty.count({ where: { user: { role: "FACULTY", isActive: true } } }),
    prisma.researchCell.count({ where: { isActive: true } }),
    prisma.continuingThesis.count({ where: { endedAt: null } }),
    prisma.continuingMembershipChange.count({ where: { status: "PENDING" } }),
    prisma.supervisorReassignmentCase.count({ where: { status: "PENDING" } }),
    prisma.student.findMany({
      where: { continuingParticipation: { some: qualifyingWithdrawal } },
      select: { id: true, continuingParticipation: latestWithdrawal },
    }),
  ]);
  const holds = withdrawals.filter(row => withdrawalHold(row.id, row.continuingParticipation)).length;
  return { admin, students, pending, faculty, cells, ongoing, transfers, reassignments, holds };
}
