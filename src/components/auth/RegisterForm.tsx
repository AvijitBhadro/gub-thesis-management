"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type FormEvent } from "react";
import { registerStudent, type RegistrationState } from "@/actions/registration";
import { authInputClass, authSubmitClass } from "./form-styles";

const initialState: RegistrationState = {};

const fields = [
  { name: "name", label: "Full name", type: "text", autoComplete: "name", maxLength: 120 },
  { name: "studentCode", label: "Student ID", type: "text", autoComplete: "off", maxLength: 30 },
  { name: "email", label: "Email address", type: "email", autoComplete: "email", maxLength: 254 },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", maxLength: 40 },
  { name: "password", label: "Password", type: "password", autoComplete: "new-password", maxLength: 72 },
  { name: "confirmPassword", label: "Confirm password", type: "password", autoComplete: "new-password", maxLength: 72 },
] as const;

export function RegisterForm() {
  // Keep the Server Action as the progressive-enhancement fallback.
  const [serverState, serverAction, serverPending] = useActionState(registerStudent, initialState);
  const submitting = useRef(false);
  const [clientState, submit, clientPending] = useActionState(async (previous: RegistrationState | null, data: FormData) => {
    try {
      return await registerStudent(previous ?? initialState, data);
    } catch {
      return {
        message: "We couldn't confirm your registration. Check your connection and try again. If your email or student ID is already registered, contact an Administrator for verification.",
        values: {
          name: String(data.get("name") ?? "").slice(0, 120),
          studentCode: String(data.get("studentCode") ?? "").slice(0, 30),
          email: String(data.get("email") ?? "").slice(0, 254),
          phone: String(data.get("phone") ?? "").slice(0, 40),
        },
      };
    } finally {
      submitting.current = false;
    }
  }, null);
  const pending = clientPending || serverPending;
  const state = clientState ?? serverState;
  const [browserErrors, setBrowserErrors] = useState<RegistrationState["fieldErrors"]>();
  const form = useRef<HTMLFormElement>(null);
  const summary = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (clientState && !clientState.success) {
      form.current?.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach(input => { input.value = ""; });
    }
    const first = fields.find(({ name }) => state.fieldErrors?.[name]);
    if (first) document.getElementById(first.name)?.focus();
    else if (state.message) summary.current?.focus();
  }, [clientState, state]);

  function showBrowserErrors(event: FormEvent<HTMLFormElement>) {
    if (!(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    const invalid = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>("input:invalid"));
    if (event.target !== invalid[0]) return;
    setBrowserErrors(Object.fromEntries(invalid.map(input => [input.name, input.validationMessage])));
    invalid[0].focus();
  }

  function submitRegistration(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || submitting.current) return;
    submitting.current = true;
    setBrowserErrors(undefined);
    const data = new FormData(event.currentTarget);
    startTransition(() => submit(data));
  }

  if (state.success) {
    return (
      <div role="status" className="feedback">
        <p className="font-semibold">Registration submitted</p>
        <p className="mt-1">Your account is pending Administrator verification. You can sign in after approval.</p>
      </div>
    );
  }

  return (
    <form ref={form} action={serverAction} onSubmit={submitRegistration} onInvalid={showBrowserErrors}
      className="space-y-5" aria-busy={pending}>
      {(browserErrors || state.fieldErrors || state.message) && (
        <p ref={summary} role="alert" tabIndex={-1}
          className="feedback">
          {browserErrors || state.fieldErrors ? "Review the highlighted fields and try again." : state.message}
        </p>
      )}
      <fieldset disabled={pending} className="grid gap-4 sm:grid-cols-2">
        {fields.map(({ name, label, type, autoComplete, maxLength }) => {
          const error = browserErrors?.[name] ?? state.fieldErrors?.[name];
          const value = name === "password" || name === "confirmPassword" ? undefined : state.values?.[name];
          const description = error ? `${name}-error` : name === "password" ? "password-hint" : undefined;
          return (
            <div key={name} className="min-w-0 space-y-1.5">
              <label htmlFor={name} className="block text-sm font-medium">{label}</label>
              <input
                id={name}
                name={name}
                type={type}
                autoComplete={autoComplete}
                maxLength={maxLength}
                defaultValue={value}
                required
                onInput={() => {
                  if (!browserErrors?.[name]) return;
                  const remaining = { ...browserErrors };
                  delete remaining[name];
                  setBrowserErrors(Object.keys(remaining).length ? remaining : undefined);
                }}
                aria-invalid={error ? true : undefined}
                aria-describedby={description}
                className={authInputClass}
              />
              {error ? (
                <p id={`${name}-error`} role="alert" className="text-sm text-danger">{error}</p>
              ) : name === "password" ? (
                <p id="password-hint" className="text-sm text-muted">Use at least 12 characters.</p>
              ) : null}
            </div>
          );
        })}
      </fieldset>
      <button type="submit" disabled={pending} className={authSubmitClass}>
        {pending ? "Submitting registration…" : "Create student account"}
      </button>
    </form>
  );
}
