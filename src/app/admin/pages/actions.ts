"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { NOT_SIGNED_IN, getActionUser } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { getCurrentProject } from "@/lib/project";
import {
  validatePageInput,
  type PageFormState,
  type PageFormValues,
} from "@/lib/validation";

/**
 * Server Actions for pages.
 *
 * The "use server" directive at the top of this file marks every export as a
 * function that runs ON THE SERVER, even when it is called from browser code.
 * React handles the network call for us: a <form action={createPageAction}>
 * POSTs the form, Next.js runs the function here, and the page re-renders with
 * the result. No API route to write, no fetch() to hand-roll.
 *
 * Because these are reachable by any POST request - not only through our own
 * forms - every one of them validates its input before touching the database.
 */

/** An empty structured page. Components get added by the editor and by AI. */
const EMPTY_PAGE_CONTENT = { type: "page", children: [] };

/** Prisma's code for "a unique constraint was violated". */
const UNIQUE_VIOLATION = "P2002";

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === UNIQUE_VIOLATION
  );
}

function duplicateSlugState(values: PageFormValues): PageFormState {
  return {
    status: "error",
    fieldErrors: { slug: "A page with this slug already exists." },
    values,
  };
}

function failureState(values: PageFormValues, message: string): PageFormState {
  return { status: "error", message, values };
}

export async function createPageAction(
  _prevState: PageFormState,
  formData: FormData
): Promise<PageFormState> {
  if (!(await getActionUser())) {
    return { status: "error", message: NOT_SIGNED_IN };
  }

  const result = validatePageInput(formData);

  if (!result.ok) {
    return {
      status: "error",
      fieldErrors: result.fieldErrors,
      values: result.values,
    };
  }

  const project = await getCurrentProject();

  if (!project) {
    return failureState(
      result.values,
      "No project exists yet. Run `npm run db:seed` to create one."
    );
  }

  let createdId: string;

  try {
    const page = await db.page.create({
      data: {
        projectId: project.id,
        title: result.values.title,
        slug: result.values.slug,
        status: result.values.pageStatus,
        content: EMPTY_PAGE_CONTENT,
      },
    });
    createdId = page.id;
  } catch (error) {
    if (isUniqueViolation(error)) {
      return duplicateSlugState(result.values);
    }
    console.error("createPageAction failed:", error);
    return failureState(
      result.values,
      "Could not save the page. Check that the database is running."
    );
  }

  revalidatePath("/admin/pages");
  revalidatePath("/admin");

  // redirect() throws a control-flow signal that Next.js catches, so it must
  // sit OUTSIDE the try/catch above - otherwise our catch would swallow it.
  //
  // Straight into the editor: a page with no content is not much use, so the
  // next thing you want is to add some.
  redirect(`/editor/${createdId}`);
}

export async function updatePageAction(
  id: string,
  _prevState: PageFormState,
  formData: FormData
): Promise<PageFormState> {
  if (!(await getActionUser())) {
    return { status: "error", message: NOT_SIGNED_IN };
  }

  const result = validatePageInput(formData);

  if (!result.ok) {
    return {
      status: "error",
      fieldErrors: result.fieldErrors,
      values: result.values,
    };
  }

  try {
    await db.page.update({
      where: { id },
      data: {
        title: result.values.title,
        slug: result.values.slug,
        status: result.values.pageStatus,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return duplicateSlugState(result.values);
    }
    console.error("updatePageAction failed:", error);
    return failureState(
      result.values,
      "Could not save your changes. Check that the database is running."
    );
  }

  revalidatePath("/admin/pages");
  revalidatePath(`/admin/pages/${id}`);
  revalidatePath("/admin");

  redirect(`/admin/pages?saved=${id}`);
}

export async function deletePageAction(formData: FormData): Promise<void> {
  if (!(await getActionUser())) redirect("/login");

  const id = String(formData.get("id") ?? "");

  if (!id) return;

  try {
    await db.page.delete({ where: { id } });
  } catch (error) {
    console.error("deletePageAction failed:", error);
    // Deleting something already gone is not worth an error screen.
  }

  revalidatePath("/admin/pages");
  revalidatePath("/admin");

  redirect("/admin/pages?deleted=1");
}
