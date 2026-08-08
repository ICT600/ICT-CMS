"use server";

import { redirect } from "next/navigation";

import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/policy";
import {
  createSession,
  destroySession,
  hasAnyUser,
  purgeExpiredSessions,
} from "@/lib/auth/session";
import { db } from "@/lib/db";
import { slugify } from "@/lib/validation";

export type AuthState = {
  status: "idle" | "error";
  message?: string;
  /** Kept so a failed submit does not clear what was typed. */
  values?: { email?: string; name?: string; siteName?: string };
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * First-run setup: create the first administrator, and the project if there
 * isn't one.
 *
 * Only works while no user exists. Once one does, this is closed permanently —
 * otherwise it would be an open "make yourself an admin" endpoint. Server
 * Actions are reachable by direct POST, so the check lives here, not only in
 * the page that renders the form.
 */
export async function setupAction(
  _prevState: AuthState,
  formData: FormData
): Promise<AuthState> {
  if (await hasAnyUser()) {
    return {
      status: "error",
      message: "This CMS has already been set up. Sign in instead.",
    };
  }

  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const siteName = String(formData.get("siteName") ?? "").trim();
  const siteDescription = String(formData.get("siteDescription") ?? "").trim();

  const values = { email, name, siteName };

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

  const needsProject = (await db.project.count()) === 0;

  if (needsProject && !siteName) {
    return { status: "error", message: "Give your website a name.", values };
  }

  let userId: string;

  try {
    const user = await db.user.create({
      data: {
        email,
        name: name || null,
        passwordHash: await hashPassword(password),
      },
    });
    userId = user.id;

    if (needsProject) {
      await db.project.create({
        data: {
          name: siteName,
          description: siteDescription || null,
          slug: slugify(siteName) || "my-website",
        },
      });
    }
  } catch (error) {
    console.error("setupAction failed:", error);
    return {
      status: "error",
      message: "Could not complete setup. Is the database running?",
      values,
    };
  }

  await createSession(userId);

  // redirect() throws a control-flow signal, so it must sit outside the
  // try/catch above or our own catch would swallow it.
  redirect("/admin");
}

export async function loginAction(
  _prevState: AuthState,
  formData: FormData
): Promise<AuthState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");

  const values = { email };

  if (!email || !password) {
    return { status: "error", message: "Enter your email and password.", values };
  }

  const user = await db.user.findUnique({ where: { email } });

  // The same message and the same work whether or not the account exists.
  // Skipping the hash for an unknown email would make non-existent accounts
  // answer measurably faster, which is a way to enumerate who has one.
  const passwordOk = user
    ? await verifyPassword(password, user.passwordHash)
    : await verifyPassword(password, DUMMY_HASH);

  if (!user || !passwordOk) {
    return { status: "error", message: "Email or password is incorrect.", values };
  }

  await purgeExpiredSessions();
  await createSession(user.id);

  // Only same-origin paths, so `?next=https://evil.example` cannot turn the
  // login form into an open redirect.
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/admin");
}

/**
 * A real hash to compare against when the email is unknown, so the failure
 * path costs the same as the success path. The password it encodes is
 * irrelevant and can never match a submitted one by accident.
 */
const DUMMY_HASH =
  "scrypt$16384$8$1$00000000000000000000000000000000$" +
  "0".repeat(128);

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect("/login");
}
