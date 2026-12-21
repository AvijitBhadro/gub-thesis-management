import "server-only";

import type { AcademicSemester, ThesisOutcome, ThesisStage } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";

export const STAGE_LABELS = { A: "Thesis A · CSE 400 A", B: "Thesis B · CSE 400 B", C: "Thesis C · CSE 400 C" } as const;

export const periodSelect = { id: true, academicYear: true, semester: true } as const;
type Period = { academicYear: number; semester: AcademicSemester };
const semesterOrder = { SPRING: 0, SUMMER: 1, FALL: 2 } as const;
export const periodOrder = (period: Period) => period.academicYear * 3 + semesterOrder[period.semester];

export const semesterOutcomes = {
  orderBy: { recordedAt: "desc" },
  select: { id: true, stage: true, outcome: true, academicPeriod: { select: periodSelect },
    supervisorName: true, recordedAt: true, remarks: true },
} satisfies Prisma.ContinuingThesis$semesterOutcomesArgs;

export function currentStage(latest?: { stage: ThesisStage; outcome: ThesisOutcome }): ThesisStage {
  if (!latest) return "A";
  if (latest.outcome === "NOT_PASSED") return latest.stage;
  return latest.stage === "A" ? "B" : "C";
}

export function awaitingPeriod(current: Period, latest?: Period) {
  return !!latest && periodOrder(current) <= periodOrder(latest);
}

export function outcomeWindow(period: Period | null | undefined, initial: Period, latest?: Period) {
  if (!period || periodOrder(period) < periodOrder(initial)) return "NO_PERIOD";
  return awaitingPeriod(period, latest) ? "WAIT" : "CURRENT";
}

type Latest = { stage: ThesisStage; outcome: ThesisOutcome; academicPeriod: Period };

export function compatibleStages(source: Latest | undefined, destination: Latest | undefined, period: Period | null) {
  if (currentStage(source) !== currentStage(destination)) return false;
  const cutoff = (latest: Latest | undefined) => latest && (!period || awaitingPeriod(period, latest.academicPeriod))
    ? periodOrder(latest.academicPeriod) : null;
  return cutoff(source) === cutoff(destination);
}
