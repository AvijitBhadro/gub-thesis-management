import type { ContinuingThesisEndReason } from "@/generated/prisma/enums";
import { StatusBadge } from "@/components/student/ui";

export function ThesisStatus({ reason }: { reason: ContinuingThesisEndReason | null }) {
  if (reason === "COMPLETED") return <StatusBadge label="Completed" tone="good" />;
  if (reason === "NO_PARTICIPANTS_AFTER_WITHDRAWAL") return <StatusBadge label="Ended administratively" tone="neutral" />;
  return <StatusBadge label="Ongoing" tone="info" />;
}
