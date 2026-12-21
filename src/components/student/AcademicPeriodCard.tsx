import "server-only";

import { PeriodSchedule } from "@/components/academic-periods/PeriodSchedule";
import { Card, StatusBadge } from "@/components/student/ui";
import type { getCurrentAcademicPeriod } from "@/lib/academic-periods/periods";
import { SEMESTER_LABELS } from "@/lib/academic-periods/schedule";

export function AcademicPeriodCard({ period, compact = false }: {
  period: Awaited<ReturnType<typeof getCurrentAcademicPeriod>> | undefined;
  compact?: boolean;
}) {
  const schedule = period && <PeriodSchedule schedule={period} now={new Date()} />;
  return (
    <Card title="Academic period" badge={period &&
      <StatusBadge label={`${SEMESTER_LABELS[period.semester]} ${period.academicYear}`} tone="neutral" />}>
      {period === undefined ? (
        <p role="status" className="text-sm text-muted">The academic period schedule is temporarily unavailable.</p>
      ) : period === null ? (
        <p className="text-sm text-muted">No current academic period has been published.</p>
      ) : compact ? (
        <details>
          <summary className="cursor-pointer text-sm font-medium text-brand">Team formation and proposal dates</summary>
          <div className="mt-3">{schedule}</div>
        </details>
      ) : schedule}
    </Card>
  );
}
