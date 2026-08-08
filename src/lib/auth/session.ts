import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";

import { db } from "@/lib/db";

/**
 * Sessions.
 *
 * The cookie carries a random token; the database stores only its SHA-256.
 * A leaked database dump therefore contains no usable sessions — the same
 * reason we hash passwords, applied to the thing that stands in for one.
 *
 * SHA-256 is right here and wrong for passwords: the token is 32 random bytes,
 * so there is no guessing attack to slow down. Passwords are low-entropy and
 * need scrypt's deliberate cost.
 */

export const SESSION_COOKIE = "cms_session";
const SESSION_DAYS = 30;

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** Create a session and set the cookie. Returns nothing — the cookie is the result. */
export async function createSession(userId: string): Promise<void> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

  await db.session.create({
    data: { userId, tokenHash: hashToken(token), expiresAt },
  });

  const store = await cookies();

  store.set(SESSION_COOKIE, token, {
    // Not readable from JavaScript, so an XSS bug cannot steal the session.
    httpOnly: true,
    // Only sent over HTTPS in production. Left off in development because
    // localhost is plain HTTP and the cookie would never be sent at all.
    secure: process.env.NODE_ENV === "production",
    // Blocks the cookie on cross-site POSTs, which is what makes CSRF work.
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
};

/**
 * The signed-in user, or null.
 *
 * Wrapped in React's `cache` so several components in one render share a single
 * database round trip — the layout, the topbar and a page can each ask without
 * three queries going out.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (!token) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: true },
  });

  if (!session) return null;

  // Expiry is enforced here, not just by the cookie's own lifetime — the
  // cookie is client-side data and can be replayed after it "expires".
  if (session.expiresAt.getTime() < Date.now()) {
    await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }

  return {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
  };
});

/** Sign out: delete the row, then clear the cookie. */
export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;

  if (token) {
    await db.session
      .deleteMany({ where: { tokenHash: hashToken(token) } })
      .catch(() => {});
  }

  store.delete(SESSION_COOKIE);
}

/** Has anyone been created yet? Drives the first-run setup screen. */
export async function hasAnyUser(): Promise<boolean> {
  return (await db.user.count()) > 0;
}

/** Housekeeping: drop sessions that have already expired. */
export async function purgeExpiredSessions(): Promise<void> {
  await db.session
    .deleteMany({ where: { expiresAt: { lt: new Date() } } })
    .catch(() => {});
}
