"use client";

import { useActionState, useRef, useState } from "react";
import type { ProposalFormState } from "@/actions/proposals";
import { actionClass, authInputClass, authSubmitClass } from "@/components/auth/form-styles";
import { limitLabel, selectionLabel } from "@/components/research-cells/Details";
import type { getProposalOptions } from "@/lib/proposals/queries";
import type { ProposalInput } from "@/lib/proposals/operations";

type Text = Pick<ProposalInput, "title" | "problemStatement" | "motivation">;
type Action = (state: ProposalFormState, form: FormData) => Promise<ProposalFormState>;
const button = `${authSubmitClass} sm:w-auto`;

export function ProposalForm({ action, options, revision, initial, blocked }: {
  action: Action;
  options: Awaited<ReturnType<typeof getProposalOptions>>;
  revision: string;
  initial: Text;
  blocked: boolean;
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [text, setText] = useState(initial);
  const [cellId, setCellId] = useState("");
  const [facultyId, setFacultyId] = useState("");
  const reviewButton = useRef<HTMLButtonElement>(null);
  const [reviewed, setReviewed] = useState<string | null>(null);
  const cell = options.find(entry => entry.id === cellId);
  const faculty = cell?.faculty.find(entry => entry.id === facultyId);
  const checking = reviewed === revision;
  const possible = !blocked && options.some(entry => entry.hasHead && entry.faculty.some(person => person.revisedTeamLimit !== 0));
  const error = (name: keyof ProposalInput) => state?.errors?.[name];
  const field = (name: keyof ProposalInput) => ({
    id: name, name, required: true, "aria-invalid": Boolean(error(name)), "aria-describedby": error(name) ? `${name}-error` : undefined,
    className: authInputClass,
  });
  const errorText = (name: keyof ProposalInput) => error(name) && <span id={`${name}-error`} className="text-sm text-red-800">{error(name)}</span>;

  return (
    <form action={dispatch} className="space-y-4" onChange={() => setReviewed(null)}>
      <fieldset className="grid min-w-0 gap-4 sm:grid-cols-2">
        <legend className="mb-2 font-semibold">Research preferences</legend>
        <label className="space-y-1"><span>Intended research cell</span>
          <select {...field("researchCellId")} value={cellId} onChange={event => { setCellId(event.target.value); setFacultyId(""); }}>
            <option value="">Choose a research cell</option>
            {options.map(entry => <option key={entry.id} value={entry.id} disabled={!entry.hasHead}>
              {entry.name}{entry.hasHead ? "" : " (no active Head)"}
            </option>)}
          </select>
          {errorText("researchCellId")}
        </label>
        <label className="space-y-1"><span>Preferred supervisor</span>
          <select {...field("preferredFacultyId")} value={facultyId} disabled={!cell} onChange={event => setFacultyId(event.target.value)}>
            <option value="">Choose a preferred supervisor</option>
            {cell?.faculty.map(person => <option key={person.id} value={person.id} disabled={person.revisedTeamLimit === 0}>
              {person.name}{person.revisedTeamLimit === 0 ? " (unavailable for new preferences)" : ""}
            </option>)}
          </select>
          {errorText("preferredFacultyId")}
        </label>
      </fieldset>
      {faculty && <div className="space-y-1 rounded-md bg-background p-3 text-sm break-words">
        <p>{faculty.designation} · {faculty.department}</p>
        <p>Research interests: {faculty.researchInterests.join(", ") || "Not listed"}</p>
        <p>Direct application criteria: {selectionLabel(faculty.selectionMethod)}{faculty.minCgpa === null ? "" : ` (${faculty.minCgpa.toFixed(2)})`} · Informational</p>
        <p>Team limit for thesis proposals: {limitLabel(faculty.revisedTeamLimit)}</p>
      </div>}
      <h3 className="border-t border-border pt-4 font-semibold">Research plan</h3>
      {([
        ["title", "Proposed thesis title", 160],
        ["problemStatement", "Problem statement", 5000],
        ["motivation", "Motivation of the work", 3000],
      ] as const).map(([name, label, max]) => <label key={name} className="block space-y-1">
        <span>{label}</span>
        {name === "title"
          ? <input {...field(name)} maxLength={max} minLength={5} value={text[name]} onChange={event => setText({ ...text, [name]: event.target.value })} />
          : <textarea {...field(name)} rows={5} maxLength={max} value={text[name]} onChange={event => setText({ ...text, [name]: event.target.value })} />}
        {errorText(name)}
      </label>)}
      {!possible && !blocked && <p role="status" className="text-sm text-muted">No active cell has both an active Head and a supervisor available for new preferences.</p>}
      <p className="text-sm text-muted">A supervisor preference reserves no place. Submitting locks the roster and cancels pending team invitations.</p>
      {checking && possible ? <div className="inset space-y-3">
        <p className="font-semibold">Confirm submission to {cell?.name}</p>
        <p className="text-sm">Preferred supervisor · {faculty?.name}</p>
        <label className="flex items-start gap-2 text-sm">
          <input autoFocus name="confirm" type="checkbox" value="yes" required className="mt-1 accent-brand"
            onChange={event => event.stopPropagation()} />
          I reviewed the roster, research cell and preferred supervisor and confirm submission.
        </label>
        <div className="flex flex-wrap gap-3">
          <button className={`${actionClass("decision")} w-full sm:w-auto`} disabled={pending}>{pending ? "Submitting…" : "Submit proposal"}</button>
          <button type="button" className={actionClass("secondary")} disabled={pending} onClick={() => { setReviewed(null); requestAnimationFrame(() => reviewButton.current?.focus()); }}>Cancel confirmation</button>
        </div>
      </div> : <button ref={reviewButton} className={button} type="button" disabled={!possible || pending}
        onClick={event => { if (event.currentTarget.form?.reportValidity()) setReviewed(revision); }}>Review submission</button>}
      {state && <p role="alert" className="feedback">{state.message}</p>}
    </form>
  );
}

export function WithdrawalForm({ action }: { action: Action }) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [confirming, setConfirming] = useState(false);
  const start = useRef<HTMLButtonElement>(null);
  return (
    <form action={dispatch} className="space-y-3">
      {confirming ? <>
        <label className="flex items-start gap-2 text-sm"><input autoFocus name="confirm" type="checkbox" value="yes" required className="mt-1 accent-brand" />
          Withdraw this proposal for the whole team. Members can participate in another proposal if eligible. The submitted record stays in history.
        </label>
        <div className="flex flex-wrap gap-3">
          <button className={`${actionClass("danger")} w-full sm:w-auto`} disabled={pending}>{pending ? "Withdrawing…" : "Confirm withdrawal"}</button>
          <button type="button" disabled={pending} className={actionClass("secondary")}
            onClick={() => { setConfirming(false); requestAnimationFrame(() => start.current?.focus()); }}>Cancel withdrawal</button>
        </div>
      </> : <button className={`${actionClass("danger")} w-full sm:w-auto`} type="button" ref={start} onClick={() => setConfirming(true)}>Withdraw proposal</button>}
      {state && <p role="alert" className="feedback">{state.message}</p>}
    </form>
  );
}
