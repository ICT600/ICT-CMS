"use client";

import { useFormStatus } from "react-dom";

import { deletePageAction } from "@/app/admin/pages/actions";
import { buttonStyles } from "@/components/ui/button";

/**
 * Delete, with a confirmation step.
 *
 * A Client Component because it needs onSubmit to intercept the submit and ask
 * for confirmation. It imports the Server Action directly - allowed, because
 * actions.ts is marked "use server", so what actually crosses to the browser is
 * a reference, never the function body or anything it imports.
 */
export function DeletePageButton({ id, title }: { id: string; title: string }) {
  return (
    <form
      action={deletePageAction}
      onSubmit={(event) => {
        const confirmed = window.confirm(
          `Delete "${title}"? This cannot be undone.`
        );
        if (!confirmed) event.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <DeleteSubmit />
    </form>
  );
}

/**
 * useFormStatus reports the state of the nearest parent <form>, so this has to
 * be its own component rendered inside the form rather than beside it.
 */
function DeleteSubmit() {
  const { pending } = useFormStatus();

  return (
    <button type="submit" disabled={pending} className={buttonStyles.danger}>
      {pending ? "Deleting…" : "Delete"}
    </button>
  );
}
