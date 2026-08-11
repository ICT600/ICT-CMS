import "server-only";

/**
 * Sign-in rate limiting.
 *
 * Until now the only thing slowing a guessing attack was scrypt's ~100 ms per
 * attempt. That is friction, not a control: it still allows tens of thousands
 * of guesses a day against a single account, and it does so quietly.
 *
 * **In-process, deliberately.** This CMS is one Node process per customer, so
 * a Map in memory sees every attempt that reaches the application - which is
 * the whole population. A database table would survive restarts but add a
 * write on every failed sign-in, and a Redis dependency would add an install
 * step to a product whose selling point is that it installs anywhere.
 *
 * What that costs, stated plainly:
 *
 * - **A restart clears the counters.** An attacker who can restart your server
 *   has larger capabilities than password guessing.
 * - **It does not survive horizontal scaling.** If this ever runs behind more
 *   than one process, this file is the thing that must change - see the note
 *   in ARCHITECTURE.md rather than assuming it still holds.
 *
 * Attempts are counted per email *and* per IP. Per-email alone lets one
 * attacker spread guesses across many accounts; per-IP alone lets a botnet
 * through. Neither key is trusted for anything but counting.
 */

const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

/** Stop the map growing without bound on a long-running server. */
const MAX_TRACKED_KEYS = 10_000;

type Bucket = { count: number; firstAttemptAt: number; blockedUntil: number };

const buckets = new Map<string, Bucket>();

function now(): number {
  return Date.now();
}

function sweep(current: number): void {
  for (const [key, bucket] of buckets) {
    const expired =
      current - bucket.firstAttemptAt > WINDOW_MS && bucket.blockedUntil < current;
    if (expired) buckets.delete(key);
  }

  // If a flood of distinct keys outpaces expiry, drop the oldest rather than
  // let memory grow. Losing a counter fails open for one key, which is a
  // better failure than exhausting the process.
  if (buckets.size > MAX_TRACKED_KEYS) {
    const oldest = [...buckets.entries()]
      .sort((a, b) => a[1].firstAttemptAt - b[1].firstAttemptAt)
      .slice(0, buckets.size - MAX_TRACKED_KEYS);

    for (const [key] of oldest) buckets.delete(key);
  }
}

export type RateLimitVerdict =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

/**
 * Check every key before doing any password work.
 *
 * Checking is separate from recording so a *successful* sign-in does not count
 * against the limit - otherwise ten logins in a busy afternoon would lock
 * someone out of their own CMS.
 */
export function checkSignInAllowed(keys: string[]): RateLimitVerdict {
  const current = now();
  sweep(current);

  let longestBlock = 0;

  for (const key of keys) {
    const bucket = buckets.get(key);
    if (bucket && bucket.blockedUntil > current) {
      longestBlock = Math.max(longestBlock, bucket.blockedUntil - current);
    }
  }

  if (longestBlock > 0) {
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(longestBlock / 1000),
    };
  }

  return { allowed: true };
}

/** Count a failed attempt against each key, blocking once the limit is hit. */
export function recordFailedSignIn(keys: string[]): void {
  const current = now();

  for (const key of keys) {
    const bucket = buckets.get(key);

    if (!bucket || current - bucket.firstAttemptAt > WINDOW_MS) {
      buckets.set(key, {
        count: 1,
        firstAttemptAt: current,
        blockedUntil: 0,
      });
      continue;
    }

    bucket.count += 1;

    if (bucket.count >= MAX_ATTEMPTS) {
      bucket.blockedUntil = current + WINDOW_MS;
    }
  }
}

/** Clear the counters for a successful sign-in, so normal use never accumulates. */
export function clearSignInAttempts(keys: string[]): void {
  for (const key of keys) buckets.delete(key);
}

/** Test seam: the limiter is process state, so a test must be able to reset it. */
export function resetRateLimiterForTests(): void {
  buckets.clear();
}

export const RATE_LIMIT_SETTINGS = { WINDOW_MS, MAX_ATTEMPTS };
