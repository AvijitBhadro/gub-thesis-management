"use client";

import { useActionState, useRef, useState } from "react";
import type { ReviewActionState } from "@/actions/review";
import { actionClass, authInputClass, authSubmitClass } from "@/components/auth/form-styles";
import { limitLabel, selectionLabel } from "@/components/research-cells/Details";
import type { getReviewDetail } from "@/lib/review/queries";

type Action = (state: ReviewActionState, form: FormData) => Promise<ReviewActionState>;
type Supervisor = NonNullable<Awaited<ReturnType<typeof getReviewDetail>>>["supervisors"][number];
const button = `${authSubmitClass} sm:w-auto`;

function Acknowledge({ name, label }: { name: string; label: string }) {
  return <label className="flex gap-2 text-sm">
    <input name={name} type="checkbox" value="yes" required className="mt-1 accent-brand" />{label}
  </label>;
}

export function StartReview({ action }: { action: Action }) {
  const [state, dispatch, pending] = useActionState(action, null);
  return <form action={dispatch} className="space-y-2">
    <input type="hidden" name="intent" value="start" />
    <button className={button} disabled={pending}>{pending ? "Starting…" : "Start review"}</button>
    {state && <p role={state.ok ? "status" : "alert"} className="feedback">{state.message}</p>}
  </form>;
}

export function DecisionForm({ action, supervisors, preferredId, blocked, archived }: {
  action: Action; supervisors: Supervisor[]; preferredId: string; blocked: boolean; archived: boolean;
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [choice, setChoice] = useState(supervisors.some(item => item.id === preferredId && !item.blocker) ? preferredId : "");
  const [decision, setDecision] = useState<"approve" | "reject" | null>(null);
  const approve = useRef<HTMLButtonElement>(null);
  const reject = useRef<HTMLButtonElement>(null);
  const [feedback, setFeedback] = useState("");
  const [reason, setReason] = useState("");
  const supervisor = supervisors.find(item => item.id === choice);
  const alternative = decision === "approve" && choice !== preferredId;
  const preferred = supervisors.find(item => item.id === preferredId);
  const ready = Boolean(supervisor && !supervisor.blocker && !blocked);

  return <form action={dispatch} className="space-y-4">
    <label className="block space-y-1">
      <span>Confirmed supervisor for approval</span>
      <select name="supervisorId" className={authInputClass} value={choice}
        onChange={event => { setChoice(event.target.value); setDecision(null); }}>
        <option value="">Choose a supervisor</option>
        {supervisors.map(item => <option key={item.id} value={item.id} disabled={Boolean(item.blocker)}>
          {item.name}{item.id === preferredId ? " (preferred)" : ""} · {item.workload} assigned{item.blocker ? ` · ${item.blocker}` : ""}
        </option>)}
      </select>
    </label>
    {preferred?.blocker && <p className="text-sm text-danger">Preferred supervisor unavailable · {preferred.name} · {preferred.blocker}</p>}
    {supervisor && <div className="inset space-y-1 text-sm">
      <p>Confirmed workload: {supervisor.workload} {supervisor.workload === 1 ? "team" : "teams"}</p>
      <p>Team limit for thesis proposals: {limitLabel(supervisor.limit)}</p>
      <p>Direct application criteria: {selectionLabel(supervisor.selectionMethod)}
        {supervisor.minCgpa === null ? "" : ` (${supervisor.minCgpa.toFixed(2)})`} · Informational</p>
    </div>}
    {decision ? <>
      <input type="hidden" name="intent" value={decision} />
      <fieldset key={decision} className="space-y-3 rounded-md border border-border p-4" disabled={pending}>
        <legend className="px-1 font-semibold">{decision === "approve" ? "Confirm approval and allocation" : "Confirm rejection"}</legend>
        <label className="block space-y-1">
          <span>{decision === "reject" ? "Rejection feedback for students (required)" : "Approval remarks for students (optional)"}</span>
          <textarea autoFocus name="feedback" rows={3} className={authInputClass} value={feedback}
            onChange={event => setFeedback(event.target.value)} maxLength={2000} required={decision === "reject"} />
        </label>
        {alternative && <>
          <label className="block space-y-1"><span>Reason for alternative allocation (required)</span>
            <textarea name="alternativeReason" rows={3} className={authInputClass} value={reason}
              onChange={event => setReason(event.target.value)} maxLength={2000} required />
          </label>
          <Acknowledge name="alternativeAgreed" label="The proposed supervisor and all participating team members agreed offline." />
        </>}
        {decision === "approve" && supervisor?.self &&
          <Acknowledge name="selfConsultation" label="I consulted another relevant faculty member about allocating this team to myself." />}
        <Acknowledge name="consultation" label="Relevant academic consultation occurred offline." />
        {archived && <Acknowledge name="archived" label="This proposal remains in its archived period. The decision does not register students retroactively." />}
        <Acknowledge name="confirm" label="I confirm this final academic decision." />
        <div className="flex flex-wrap gap-3">
          <button className={`${actionClass(decision === "approve" ? "decision" : "danger")} w-full sm:w-auto`} disabled={decision === "approve" && !ready}>{decision === "approve" ? "Confirm approval" : "Confirm rejection"}</button>
          <button type="button" className={actionClass("secondary")} onClick={() => {
            const trigger = decision === "approve" ? approve : reject;
            setDecision(null);
            requestAnimationFrame(() => trigger.current?.focus());
          }}>Cancel confirmation</button>
        </div>
      </fieldset>
    </> : <div className="flex flex-wrap gap-3">
      <button ref={approve} className={button} type="button" disabled={!ready || pending} onClick={() => setDecision("approve")}>Review approval</button>
      <button ref={reject} className={`${actionClass("danger")} w-full sm:w-auto`} type="button" disabled={pending} onClick={() => setDecision("reject")}>Review rejection</button>
    </div>}
    {state && <p role={state.ok ? "status" : "alert"} className="feedback">{state.message}</p>}
  </form>;
}
