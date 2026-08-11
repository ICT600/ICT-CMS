"use client";

import { useActionState, useState } from "react";

import { updateSettingsAction } from "@/app/admin/settings/actions";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Field,
  FormError,
  inputClassName,
  inputErrorClassName,
} from "@/components/ui/form";
import {
  IDLE_SETTINGS_FORM_STATE,
  type SettingsFormValues,
} from "@/lib/validation";

const DESCRIPTION_LIMIT = 500;

/**
 * The site settings form.
 *
 * The description is not merely a label: it is pasted into every AI prompt, so
 * the hint below it is written to get a useful one rather than a decorative
 * one. This is the cheapest quality improvement available to page generation.
 */
export function SettingsForm({
  initialValues,
}: {
  initialValues: SettingsFormValues;
}) {
  const [state, formAction, pending] = useActionState(
    updateSettingsAction,
    IDLE_SETTINGS_FORM_STATE
  );

  const [fields, setFields] = useState(initialValues);

  // Every response - saved or failed - echoes back what the server validated.
  // Adopting it keeps a failed submit from discarding typing, and lets a saved
  // one show the normalised URL ("example.com" -> "https://example.com")
  // without a reload. Comparing by identity is enough: the action returns a
  // fresh object each time.
  const [echoed, setEchoed] = useState<SettingsFormValues | null>(null);
  if (state.values && state.values !== echoed) {
    setEchoed(state.values);
    setFields(state.values);
  }

  const errors = state.fieldErrors ?? {};

  function update(field: keyof SettingsFormValues, value: string) {
    setFields((current) => ({ ...current, [field]: value }));
  }

  return (
    <form action={formAction} className="space-y-5">
      {state.status === "error" ? <FormError message={state.message} /> : null}
      {state.status === "saved" ? (
        <div
          role="status"
          className="rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm text-green-800"
        >
          {state.message}
        </div>
      ) : null}

      <Card className="space-y-5 p-5">
        <Field
          label="Site name"
          htmlFor="name"
          error={errors.name}
          hint="Shown in the browser tab on your public pages, and in this admin."
        >
          <input
            id="name"
            name="name"
            type="text"
            value={fields.name}
            onChange={(event) => update("name", event.target.value)}
            placeholder="Acme Freight"
            maxLength={120}
            autoComplete="off"
            aria-invalid={Boolean(errors.name)}
            className={`${inputClassName} ${errors.name ? inputErrorClassName : ""}`}
          />
        </Field>

        <Field
          label="Description"
          htmlFor="description"
          error={errors.description}
          hint={
            <>
              What this site is and who it is for.{" "}
              <strong className="font-medium text-neutral-600">
                The AI reads this before writing any page
              </strong>
              , so a specific description — what you sell, to whom, what makes
              you different — produces noticeably better copy than a vague one.
            </>
          }
        >
          <textarea
            id="description"
            name="description"
            rows={4}
            value={fields.description}
            onChange={(event) => update("description", event.target.value)}
            placeholder="Refrigerated road freight across South India for food manufacturers. Same-day quotes, temperature-logged deliveries."
            maxLength={DESCRIPTION_LIMIT}
            aria-invalid={Boolean(errors.description)}
            className={`${inputClassName} ${errors.description ? inputErrorClassName : ""} resize-y`}
          />
          <p className="mt-1 text-right text-xs tabular-nums text-neutral-400">
            {fields.description.length} / {DESCRIPTION_LIMIT}
          </p>
        </Field>

        <Field
          label="Site URL"
          htmlFor="siteUrl"
          error={errors.siteUrl}
          hint="Where this site will live, e.g. https://example.com. Optional — leave it blank until you have a domain. Used to build absolute links in page metadata."
        >
          <input
            id="siteUrl"
            name="siteUrl"
            type="text"
            inputMode="url"
            value={fields.siteUrl}
            onChange={(event) => update("siteUrl", event.target.value)}
            placeholder="https://example.com"
            maxLength={300}
            autoComplete="off"
            aria-invalid={Boolean(errors.siteUrl)}
            className={`${inputClassName} ${errors.siteUrl ? inputErrorClassName : ""} font-mono`}
          />
        </Field>
      </Card>

      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save settings"}
      </Button>
    </form>
  );
}
