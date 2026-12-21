import type { ThesisStage, ThesisOutcome } from "@/generated/prisma/enums";
import { STAGE_LABELS } from "@/lib/continuing-theses/stages";

const stages: ThesisStage[] = ["A", "B", "C"];

export function ThesisProgress({ current, outcomes }: {
  current?: ThesisStage;
  outcomes: { stage: ThesisStage; outcome: ThesisOutcome }[];
}) {
  return <ol aria-label="Thesis progression" className="my-5 grid grid-cols-3 gap-2">
    {stages.map(stage => {
      // Only mark passes visible during this participation, including for later entrants.
      const result = outcomes.find(row => row.stage === stage)?.outcome;
      const active = current === stage;
      const passed = result === "PASSED";
      const label = active ? "Current" : passed ? "Passed" :
        !current || stages.indexOf(stage) < stages.indexOf(current) ? "Earlier stage" : "Upcoming";
      return <li key={stage} aria-current={active ? "step" : undefined}
        className={`rounded-control border-t-4 px-2 py-2.5 text-center text-sm sm:px-3 sm:text-left ${
          active ? "border-brand bg-positive text-brand-strong" :
          passed ? "border-brand/60 bg-background text-brand" : "border-border bg-background text-muted"
        }`}>
        <p className="font-semibold"><span className="sm:hidden">Thesis {stage}</span>
          <span className="hidden sm:inline">{STAGE_LABELS[stage]}</span></p>
        <p className="mt-1 text-xs font-medium">{label}</p>
      </li>;
    })}
  </ol>;
}
