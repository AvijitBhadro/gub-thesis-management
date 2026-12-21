"use client";

import { useActionState, useRef, useState, type ReactNode } from "react";
import type { OrganizationState } from "@/actions/research-cells";
import { actionClass } from "@/components/auth/form-styles";

export function OrganizationForm({ action, label, intent, confirmation, children }: {
  action: (state: OrganizationState, form: FormData) => Promise<OrganizationState>;
  label: string;
  intent?: string;
  confirmation?: string;
  children?: ReactNode;
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  const [checking, setChecking] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const destructive = intent === "deactivate" || intent === "remove";
  const tone = destructive ? "danger" : intent === "appoint" ? "decision" : "primary";
  const button = `${actionClass(tone)} w-full sm:w-auto`;
  return (
    <form action={dispatch} aria-busy={pending} className="space-y-3">
      {intent && <input type="hidden" name="intent" value={intent} />}
      {children}
      <div className="flex flex-wrap items-center gap-3">
        {confirmation && !checking ? (
          <button ref={trigger} type="button" disabled={pending} className={button}
            onClick={() => setChecking(true)}>{label}</button>
        ) : (
          <>
            {confirmation && (
              <label className="inset flex w-full items-start gap-2 text-sm">
                <input autoFocus className="mt-1 accent-brand" name="confirm" type="checkbox" value="yes" required />
                {confirmation}
              </label>
            )}
            <button type="submit" disabled={pending} className={button}>
              {pending ? "Saving…" : confirmation ? `Confirm: ${label}` : label}
            </button>
            {confirmation && <button type="button" disabled={pending} className={actionClass("secondary")}
              onClick={() => { setChecking(false); requestAnimationFrame(() => trigger.current?.focus()); }}>Cancel</button>}
          </>
        )}
      </div>
      {state && <p role={state.ok ? "status" : "alert"} className="feedback">
        {state.message}
      </p>}
    </form>
  );
}
