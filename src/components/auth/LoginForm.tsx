"use client";

import { useActionState, useId } from "react";
import { login, type LoginState } from "@/actions/auth";
import { authInputClass, authSubmitClass } from "./form-styles";

const initialState: LoginState = {};

export function LoginForm() {
  const emailId = useId();
  const passwordId = useId();
  const [state, formAction, pending] = useActionState(login, initialState);

  return (
    <form action={formAction} className="space-y-5">
      {state.error ? (
        <p
          role="alert"
          className="feedback"
        >
          {state.error}
        </p>
      ) : null}

      <div className="space-y-1.5">
        <label htmlFor={emailId} className="block text-sm font-medium">
          Email address
        </label>
        <input
          id={emailId}
          name="email"
          type="email"
          autoComplete="username"
          defaultValue={state.email}
          required
          className={authInputClass}
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor={passwordId} className="block text-sm font-medium">
          Password
        </label>
        <input
          id={passwordId}
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className={authInputClass}
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className={authSubmitClass}
      >
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
