"use client";

import { useActionState } from "react";

import { setupAction, type AuthState } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Field, FormError, inputClassName } from "@/components/ui/form";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/policy";

export function SetupForm({ needsProject }: { needsProject: boolean }) {
  const [state, formAction, pending] = useActionState<AuthState, FormData>(
    setupAction,
    { status: "idle" }
  );

  return (
    <form action={formAction} className="space-y-4">
      {state.status === "error" ? <FormError message={state.message} /> : null}

      <Field label="Your name" htmlFor="name" hint="Optional.">
        <input
          id="name"
          name="name"
          type="text"
          autoComplete="name"
          autoFocus
          defaultValue={state.values?.name ?? ""}
          className={inputClassName}
        />
      </Field>

      <Field label="Email" htmlFor="email">
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue={state.values?.email ?? ""}
          className={inputClassName}
        />
      </Field>

      <Field
        label="Password"
        htmlFor="password"
        hint={`At least ${MIN_PASSWORD_LENGTH} characters. A memorable phrase beats a short, cryptic one.`}
      >
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD_LENGTH}
          className={inputClassName}
        />
      </Field>

      {needsProject ? (
        <>
          <div className="border-t border-neutral-200 pt-4">
            <p className="text-sm font-medium text-neutral-800">Your website</p>
          </div>

          <Field label="Website name" htmlFor="siteName">
            <input
              id="siteName"
              name="siteName"
              type="text"
              required
              placeholder="Acme Logistics"
              defaultValue={state.values?.siteName ?? ""}
              className={inputClassName}
            />
          </Field>

          <Field
            label="What it's about"
            htmlFor="siteDescription"
            hint="One or two sentences. The AI uses this when it writes pages, so it is worth filling in."
          >
            <textarea
              id="siteDescription"
              name="siteDescription"
              rows={3}
              placeholder="Freight forwarding for small manufacturers across Europe."
              className={`${inputClassName} resize-y`}
            />
          </Field>
        </>
      ) : null}

      <Button type="submit" disabled={pending} className="w-full">
        {pending ? "Setting up…" : "Create account"}
      </Button>
    </form>
  );
}
