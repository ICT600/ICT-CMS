"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Field,
  FormError,
  inputClassName,
  inputErrorClassName,
} from "@/components/ui/form";
import {
  IDLE_PAGE_FORM_STATE,
  slugify,
  type PageFormState,
  type PageFormValues,
} from "@/lib/validation";

type PageFormAction = (
  state: PageFormState,
  formData: FormData
) => Promise<PageFormState>;

/**
 * The create/edit form for a page's metadata.
 *
 * `useActionState` wires a Server Action to a form and gives us three things:
 *   state   - what the action returned last time (errors, or the idle state)
 *   action  - the function to hand to <form action={...}>
 *   pending - true while the request is in flight, for disabling the button
 *
 * On success the action redirects, so `state` only ever holds failures.
 */
export function PageForm({
  action,
  initialValues,
  submitLabel,
  autoSlug = false,
}: {
  action: PageFormAction;
  initialValues: PageFormValues;
  submitLabel: string;
  /** Derive the slug from the title as it is typed (new pages only). */
  autoSlug?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    action,
    IDLE_PAGE_FORM_STATE
  );

  // After a failed submit the server echoes back what was typed, so nothing
  // is lost. Before any submit, fall back to the values we were given.
  const values = state.values ?? initialValues;

  const [title, setTitle] = useState(values.title);
  const [slug, setSlug] = useState(values.slug);
  // Once the user edits the slug themselves, stop overwriting it.
  const [slugTouched, setSlugTouched] = useState(false);

  const errors = state.fieldErrors ?? {};

  function handleTitleChange(next: string) {
    setTitle(next);
    if (autoSlug && !slugTouched) {
      setSlug(slugify(next));
    }
  }

  return (
    <form action={formAction} className="space-y-5">
      <FormError message={state.message} />

      <Card className="space-y-5 p-5">
        <Field label="Title" htmlFor="title" error={errors.title}>
          <input
            id="title"
            name="title"
            type="text"
            value={title}
            onChange={(event) => handleTitleChange(event.target.value)}
            placeholder="About us"
            maxLength={200}
            autoComplete="off"
            aria-invalid={Boolean(errors.title)}
            className={`${inputClassName} ${errors.title ? inputErrorClassName : ""}`}
          />
        </Field>

        <Field
          label="Slug"
          htmlFor="slug"
          error={errors.slug}
          hint={
            <>
              The page&apos;s URL. Lowercase letters, numbers and hyphens:{" "}
              <code className="font-mono">/{slug || "about-us"}</code>
            </>
          }
        >
          <input
            id="slug"
            name="slug"
            type="text"
            value={slug}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(event.target.value);
            }}
            placeholder="about-us"
            maxLength={100}
            autoComplete="off"
            aria-invalid={Boolean(errors.slug)}
            className={`${inputClassName} ${errors.slug ? inputErrorClassName : ""} font-mono`}
          />
        </Field>

        <Field
          label="Status"
          htmlFor="pageStatus"
          hint="Drafts are not visible on the public site."
        >
          <select
            id="pageStatus"
            name="pageStatus"
            defaultValue={values.pageStatus}
            className={inputClassName}
          >
            <option value="DRAFT">Draft</option>
            <option value="PUBLISHED">Published</option>
          </select>
        </Field>
      </Card>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : submitLabel}
        </Button>
        <Link href="/admin/pages" className={buttonStyles.secondary}>
          Cancel
        </Link>
      </div>
    </form>
  );
}
