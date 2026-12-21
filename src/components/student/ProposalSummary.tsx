import type { ThesisProposalStatus } from "@/generated/prisma/enums";
import { StatusBadge, type Tone } from "./ui";

export function ProposalStatus({ status }: { status: ThesisProposalStatus }) {
  const labels = {
    SUBMITTED: "Submitted", UNDER_REVIEW: "Under review", APPROVED: "Approved", REJECTED: "Rejected", WITHDRAWN: "Withdrawn",
  };
  const tones: Record<ThesisProposalStatus, Tone> = {
    SUBMITTED: "info", UNDER_REVIEW: "info", APPROVED: "good", REJECTED: "warning", WITHDRAWN: "neutral",
  };
  return <StatusBadge label={labels[status]} tone={tones[status]} />;
}
