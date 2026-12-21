"use client";

import { createContext, type ReactNode, useActionState, useContext, useId, useRef, useState } from "react";
import type { PeriodFormState } from "@/actions/academic-periods";
import { actionClass, authInputClass, authSubmitClass } from "@/components/auth/form-styles";
import { SEMESTER_LABELS } from "@/lib/academic-periods/schedule";

const DATE_FIELDS = [
  ["teamFormationOpensAt", "Team formation opens"],
  ["teamFormationClosesAt", "Team formation closes"],
  ["teamReorganizationDeadlineAt", "Team reorganization deadline"],
  ["proposalSubmissionOpensAt", "Proposal submission opens"],
  ["proposalSubmissionClosesAt", "Proposal submission closes"],
] as const;

type FormAction = (state: PeriodFormState, formData: FormData) => Promise<PeriodFormState>;
export type PeriodFormValues = Record<"semester" | "academicYear" | (typeof DATE_FIELDS)[number][0], string>;

// Retained routes share one document. Publication errors must link to this editor's fields.
const EditorId = createContext<string | null>(null);

export function AcademicPeriodEditor({ children }: { children: ReactNode }) {
  const id = useId();
  return <EditorId value={id}><div className="space-y-4">{children}</div></EditorId>;
}

function usePeriodFieldId() {
  const formId = useId();
  const prefix = useContext(EditorId) ?? formId;
  return (field: keyof PeriodFormValues) => `${prefix}-${field}`;
}

export function AcademicPeriodForm({ action, initialValues, current = false }: {
  action: FormAction;
  initialValues: PeriodFormValues;
  current?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const fieldId = usePeriodFieldId();
  const saveButton = useRef<HTMLButtonElement>(null);
  const [values, setValues] = useState(initialValues);
  const [dismissed, setDismissed] = useState<PeriodFormState["confirmation"]>();
  const confirmation = dismissed === state.confirmation ? undefined : state.confirmation;

  function update(field: keyof PeriodFormValues, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
    setDismissed(state.confirmation);
  }

  function fieldError(field: keyof PeriodFormValues) {
    const error = state.errors?.[field];
    return error && <p id={`${fieldId(field)}-error`} className="text-sm text-danger">{error}</p>;
  }

  function errorAttributes(field: keyof PeriodFormValues) {
    return state.errors?.[field] ? { "aria-invalid": true, "aria-describedby": `${fieldId(field)}-error` } : {};
  }

  return (
    <form action={formAction} aria-busy={pending} className="space-y-5">
      {state.message && <p role="alert" className="feedback">{state.message}</p>}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 font-medium">Period identity</legend>
        {current ? (
          <>
            <input type="hidden" name="semester" value={values.semester} />
            <input type="hidden" name="academicYear" value={values.academicYear} />
            <p className="text-sm text-muted sm:col-span-2">The semester and academic year are fixed after publication.</p>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <label htmlFor={fieldId("semester")} className="block text-sm font-medium">Semester</label>
              <select id={fieldId("semester")} name="semester" className={authInputClass} value={values.semester}
                onChange={(event) => update("semester", event.target.value)} required {...errorAttributes("semester")}>
                <option value="">Select a semester</option>
                {Object.entries(SEMESTER_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              {fieldError("semester")}
            </div>
            <div className="space-y-1.5">
              <label htmlFor={fieldId("academicYear")} className="block text-sm font-medium">Academic year</label>
              <input id={fieldId("academicYear")} name="academicYear" inputMode="numeric" pattern="[1-9][0-9]{3}"
                maxLength={4} className={authInputClass} value={values.academicYear}
                onChange={(event) => update("academicYear", event.target.value)} required {...errorAttributes("academicYear")} />
              {fieldError("academicYear")}
            </div>
          </>
        )}
      </fieldset>
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-3 font-medium">Schedule (Asia/Dhaka)</legend>
        <p className="text-sm text-muted sm:col-span-2">Use local dates and whole minutes. Opening and closing times define when students can act.</p>
        {!current && <p className="text-sm text-muted sm:col-span-2">You can save a draft with dates missing. Set all five dates and times before publishing.</p>}
        {DATE_FIELDS.map(([field, label]) => (
          <div key={field} className={`min-w-0 space-y-1.5 ${field === "teamReorganizationDeadlineAt" ? "border-y border-border py-4 sm:col-span-2" : ""}`}>
            <label htmlFor={fieldId(field)} className="block text-sm font-medium">{label}</label>
            <input id={fieldId(field)} name={field} type="datetime-local" className={authInputClass}
              min="1000-01-01T00:00" max="9999-12-31T23:59" value={values[field]} required={current}
              onChange={(event) => update(field, event.target.value)} {...errorAttributes(field)} />
            {fieldError(field)}
          </div>
        ))}
      </fieldset>
      {confirmation ? (
        <fieldset disabled={pending} className="space-y-3 rounded-md border border-border bg-background p-4">
          <legend className="px-1 font-medium">Confirm schedule changes</legend>
          <ul role="status" className="list-disc space-y-1 pl-5 text-sm">
            {confirmation.effects.map((effect) => <li key={effect}>{effect}</li>)}
          </ul>
          <label className="flex items-start gap-2 text-sm">
            <input autoFocus key={confirmation.token} className="mt-0.5 size-4 accent-brand" type="checkbox"
              name="confirmSchedule" value={confirmation.token} required />
            I understand the immediate changes to the schedule.
          </label>
          <div className="flex flex-wrap items-center gap-4">
            <button className={`${actionClass("decision")} w-full sm:w-auto`}>Confirm and save</button>
            <button type="button" onClick={() => { setDismissed(state.confirmation); requestAnimationFrame(() => saveButton.current?.focus()); }}
              className={actionClass("secondary")}>Cancel confirmation</button>
          </div>
        </fieldset>
      ) : (
        <button ref={saveButton} type="submit" disabled={pending}
          className={`${authSubmitClass} sm:w-auto`}>
          {pending ? "Saving…" : current ? "Save schedule" : "Save draft"}
        </button>
      )}
    </form>
  );
}

export function AcademicPeriodStatusForm({ action, operation, currentLabel }: {
  action: FormAction;
  operation: "publish" | "archive";
  currentLabel?: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  const trigger = useRef<HTMLButtonElement>(null);
  const fieldId = usePeriodFieldId();
  const [review, setReview] = useState(false);
  const needsConfirmation = operation === "archive" || Boolean(currentLabel);
  const button = `${actionClass(operation === "archive" ? "danger" : "decision")} w-full sm:w-auto`;
  const label = operation === "archive" ? "Archive current period" : "Publish draft";
  const errors = DATE_FIELDS.filter(([field]) => state.errors?.[field]);

  return (
    <form action={formAction} aria-busy={pending} className="space-y-3">
      {operation === "publish" && <p className="text-sm">Publishing uses the saved draft. Save only if you changed the schedule.</p>}
      {state.message && <div role="alert" className="feedback space-y-2">
        <p>{state.message}</p>
        {errors.length > 0 && <ul className="list-disc space-y-1 pl-5">
          {errors.map(([field, label]) => <li key={field}>
            <a
              href={`#${fieldId(field)}`}
              className="font-medium underline"
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
                // Native fragment navigation can blur datetime-local fields in Firefox.
                const input = document.getElementById(fieldId(field));
                if (!input) return;
                event.preventDefault();
                input.focus({ preventScroll: true });
                input.scrollIntoView({ block: "center" });
              }}
            >{label}</a>{": "}{state.errors?.[field]}
          </li>)}
        </ul>}
      </div>}
      {needsConfirmation && !review ? (
        <button ref={trigger} type="button" onClick={() => setReview(true)} className={button}>{label}</button>
      ) : (
        <fieldset disabled={pending} className="space-y-3">
          {needsConfirmation ? (
            <>
              <p className="text-sm">
                {operation === "archive"
                  ? "Students will have no current schedule until another period is published. This period will remain in the archive."
                  : `${currentLabel} will be archived. Students will see this draft’s schedule as the current period.`}
              </p>
              <label className="flex items-start gap-2 text-sm">
                <input autoFocus type="checkbox" name="confirmLifecycle" value="yes" required className="mt-0.5 size-4 accent-brand" />
                I understand the change to the current period.
              </label>
            </>
          ) : null}
          <div className="flex flex-wrap items-center gap-4">
            <button className={button}>{needsConfirmation ? `Confirm ${operation === "archive" ? "archive" : "replacement"}` : label}</button>
            {needsConfirmation && <button type="button" onClick={() => { setReview(false); requestAnimationFrame(() => trigger.current?.focus()); }}
              className={actionClass("secondary")}>Cancel</button>}
          </div>
        </fieldset>
      )}
    </form>
  );
}
