"use server";

import { revalidatePath } from "next/cache";

import { NOT_SIGNED_IN, getActionUser } from "@/lib/auth/guard";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/policy";
import { destroySession } from "@/lib/auth/session";
import { db } from "@/lib/db";

/**
 * Administrator management.
 *
 * There are still no roles: everyone who can sign in is an administrator, so
 * any signed-in user may add or remove another. That is what a single-operator
 * self-hosted CMS asks for, and adding roles before there is a second kind of
 * user would be inventing a requirement.
 *
 * The one rule that is not negotiable: **the last account cannot be deleted.**
 * A CMS with no users has no way back in short of SQL.
 */

export type UserFormState = {
  status: "idle" | "saved" | "error";
  message?: string;
  values?: { email?: string; name?: string };
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function addUserAction(
  _prevState: UserFormState,
  formData: FormData
): Promise<UserFormState> {
  if (!(await getActionUser())) {
    return { status: "error", message: NOT_SIGNED_IN };
  }

  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const name = String(formData.get("name") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  const values = { email, name };

  if (!EMAIL_PATTERN.test(email)) {
    return { status: "error", message: "Enter a valid email address.", values };
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      status: "error",
      message: `Use at least ${MIN_PASSWORD_LENGTH} characters. Length matters more than symbols.`,
      values,
    };
  }

  try {
    await db.user.create({
      data: {
        email,
        name: name || null,
        passwordHash: await hashPassword(password),
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return {
        status: "error",
        message: "An account with that email already exists.",
        values,
      };
    }
    console.error("addUserAction failed:", error);
    return { status: "error", message: "Could not create the account.", values };
  }

  revalidatePath("/admin/users");

  return {
    status: "saved",
    message: `Added ${email}. Give them the password you chose — they can change it once signed in.`,
  };
}

export type DeleteResult = { ok: boolean; message?: string };

/**
 * Remove an administrator.
 *
 * Deleting a user cascades to their sessions, so anyone signed in as that
 * account is signed out at their next request rather than continuing on a
 * token for an account that no longer exists.
 */
export async function deleteUserAction(userId: string): Promise<DeleteResult> {
  const actor = await getActionUser();
  if (!actor) return { ok: false, message: NOT_SIGNED_IN };

  // Counted here rather than trusted from the page that rendered the button:
  // between render and click, someone else may have deleted the other account.
  const total = await db.user.count();

  if (total <= 1) {
    return {
      ok: false,
      message:
        "This is the only account. Deleting it would lock you out of the CMS.",
    };
  }

  try {
    await db.user.delete({ where: { id: userId } });
  } catch (error) {
    console.error("deleteUserAction failed:", error);
    return { ok: false, message: "Could not delete that account." };
  }

  revalidatePath("/admin/users");

  // Deleting yourself is allowed while others remain - but the session is now
  // orphaned, so end it deliberately rather than leaving a dead cookie.
  if (userId === actor.id) await destroySession();

  return { ok: true };
}

export type PasswordFormState = {
  status: "idle" | "saved" | "error";
  message?: string;
};

/**
 * Change your own password.
 *
 * The current password is required. Without it, anyone who found an unlocked
 * screen could lock the real owner out permanently, and a stolen session
 * cookie would become a stolen account.
 */
export async function changePasswordAction(
  _prevState: PasswordFormState,
  formData: FormData
): Promise<PasswordFormState> {
  const actor = await getActionUser();
  if (!actor) return { status: "error", message: NOT_SIGNED_IN };

  const current = String(formData.get("currentPassword") ?? "");
  const next = String(formData.get("newPassword") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (next !== confirm) {
    return { status: "error", message: "The two new passwords do not match." };
  }

  if (next.length < MIN_PASSWORD_LENGTH) {
    return {
      status: "error",
      message: `Use at least ${MIN_PASSWORD_LENGTH} characters. Length matters more than symbols.`,
    };
  }

  const user = await db.user.findUnique({ where: { id: actor.id } });
  if (!user) return { status: "error", message: NOT_SIGNED_IN };

  if (!(await verifyPassword(current, user.passwordHash))) {
    return { status: "error", message: "Your current password is not correct." };
  }

  try {
    await db.user.update({
      where: { id: actor.id },
      data: { passwordHash: await hashPassword(next) },
    });
  } catch (error) {
    console.error("changePasswordAction failed:", error);
    return { status: "error", message: "Could not change the password." };
  }

  // Other sessions are deliberately left alone. Revoking them all is the right
  // behaviour when a password changes *because it leaked*, but it also signs
  // you out of your phone for a routine change. Phase 20 keeps the simple
  // behaviour; "sign out everywhere" belongs with a proper session list.
  return { status: "saved", message: "Password changed." };
}

/** Prisma's code for "a unique constraint was violated". */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}
