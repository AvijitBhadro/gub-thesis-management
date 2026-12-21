import type { AcademicSemester, ThesisOutcome, ThesisStage } from "@/generated/prisma/enums";
import { formatDhakaDateTime, SEMESTER_LABELS } from "@/lib/academic-periods/schedule";
import { STAGE_LABELS } from "@/lib/continuing-theses/stages";

type Outcome = { id: string; stage: ThesisStage; outcome: ThesisOutcome; supervisorName: string; recordedAt: Date;
  remarks: string | null; academicPeriod: { semester: AcademicSemester; academicYear: number } };

export function OutcomeHistory({ outcomes }: { outcomes: Outcome[] }) {
  if (!outcomes.length) return <p className="text-sm text-muted">No semester outcomes to display.</p>;
  return <ol className="divide-y divide-border">{outcomes.map(row => <li className="space-y-1 break-words py-3 text-sm" key={row.id}>
    <p className="font-medium">{STAGE_LABELS[row.stage]} · {row.outcome === "PASSED" ? "Passed" : "Not Passed"}</p>
    <p className="text-muted">{SEMESTER_LABELS[row.academicPeriod.semester]} {row.academicPeriod.academicYear} · {row.supervisorName} · {formatDhakaDateTime(row.recordedAt)}</p>
    {row.remarks && <p className="whitespace-pre-wrap">{row.remarks}</p>}
  </li>)}</ol>;
}
