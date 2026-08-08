import "server-only";

import { redirect } from "next/navigation";

import { getCurrentUser, hasAnyUser, type SessionUser } from "@/lib/auth/session";

/**
 * The actual security boundary.
 *
 * `proxy.ts` also redirects signed-out visitors, but that is a convenience —
 * it only looks at whether a cookie exists, and a cookie can be forged. Every
 * protected route calls this, which validates the session against the database.
 *
 * The rule worth remembering: **the proxy is for redirects, this is for
 * authorisation.** Never protect something with the proxy alone.
 */
export async function requireUser(returnTo?: string): Promise<SessionUser> {
  const user = await getCurrentUser();

  if (user) return user;

  // A brand-new install has nobody to sign in as; send them to create the
  // first account rather than to a login form they cannot use.
  if (!(await hasAnyUser())) redirect("/setup");

  redirect(
    returnTo ? `/login?next=${encodeURIComponent(returnTo)}` : "/login"
  );
}

/**
 * The guard for Server Actions.
 *
 * Every Server Action is a public POST endpoint — protecting the page that
 * renders a form does nothing for the action behind it. Actions therefore
 * check for themselves.
 *
 * Returns null instead of redirecting, because an action's caller usually
 * wants to show a message rather than have the page navigate out from under a
 * half-finished form.
 */
export async function getActionUser(): Promise<SessionUser | null> {
  return getCurrentUser();
}

/** The message every action gives when the session has gone. */
export const NOT_SIGNED_IN = "Your session has expired. Sign in again.";
