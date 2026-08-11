"use server";

import { revalidatePath } from "next/cache";

import { NOT_SIGNED_IN, getActionUser } from "@/lib/auth/guard";
import { db } from "@/lib/db";
import { getCurrentProject } from "@/lib/project";
import {
  validateSettingsInput,
  type SettingsFormState,
  type SettingsFormValues,
} from "@/lib/validation";

/**
 * Save the site settings.
 *
 * Note what this action does NOT accept: a project id. This CMS manages one
 * website, so the row to update is the one `getCurrentProject()` returns.
 * Taking an id from the form would mean trusting the caller to name its own
 * target, which a public POST endpoint has not earned.
 */
export async function updateSettingsAction(
  _prevState: SettingsFormState,
  formData: FormData
): Promise<SettingsFormState> {
  if (!(await getActionUser())) {
    return { status: "error", message: NOT_SIGNED_IN };
  }

  const result = validateSettingsInput(formData);

  if (!result.ok) {
    return {
      status: "error",
      fieldErrors: result.fieldErrors,
      values: result.values,
    };
  }

  const project = await getCurrentProject();

  if (!project) {
    return failure(
      result.values,
      "No project exists yet. Run `npm run db:seed` to create one."
    );
  }

  try {
    await db.project.update({
      where: { id: project.id },
      data: {
        name: result.values.name,
        // Empty means "no description", not an empty string - the AI prompt
        // builder checks for null to decide whether to mention the site at all.
        description: result.values.description || null,
        siteUrl: result.siteUrl,
      },
    });
  } catch (error) {
    console.error("updateSettingsAction failed:", error);
    return failure(
      result.values,
      "Could not save your changes. Check that the database is running."
    );
  }

  // The site name appears in the admin shell and in public page titles, and
  // the description feeds AI prompts, so refresh everything that shows them.
  revalidatePath("/admin", "layout");
  revalidatePath("/", "layout");

  return {
    status: "saved",
    message: "Settings saved.",
    values: result.values,
  };
}

function failure(
  values: SettingsFormValues,
  message: string
): SettingsFormState {
  return { status: "error", message, values };
}
