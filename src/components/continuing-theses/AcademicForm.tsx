"use client";

import { useActionState, type ReactNode } from "react";
import type { AcademicActionState } from "@/actions/continuing-theses";
import { actionClass, type ActionTone } from "@/components/auth/form-styles";

export function AcademicForm({ action, submit, tone = "primary", children }: {
  action: (state: AcademicActionState, form: FormData) => Promise<AcademicActionState>;
  submit: string;
  tone?: ActionTone;
  children: ReactNode;
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  return <form action={dispatch} aria-busy={pending}>
    <fieldset className="space-y-3" disabled={pending}>
      {children}
      <button type="submit" className={`${actionClass(tone)} w-full sm:w-auto`}>{pending ? "Saving…" : submit}</button>
    </fieldset>
    {state && <p className="feedback mt-3" role={state.ok ? "status" : "alert"}>{state.message}</p>}
  </form>;
}
