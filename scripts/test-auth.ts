/**
 * Checks the sign-in rate limiter.
 *
 * This is the one part of Phase 20 that is a security control rather than a
 * screen, and it is process state rather than a database row — so it is worth
 * pinning down here instead of discovering its behaviour during an attack.
 *
 * Run with:  npm run test:auth
 */
import {
  RATE_LIMIT_SETTINGS,
  checkSignInAllowed,
  clearSignInAttempts,
  recordFailedSignIn,
  resetRateLimiterForTests,
} from "../src/lib/auth/rate-limit";

let passed = 0;
let failed = 0;

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed += 1;
    console.log(`  PASS  ${label}`);
  } else {
    failed += 1;
    console.error(`  FAIL  ${label}`);
    if (detail !== undefined) console.error("        got:", detail);
  }
}

const { MAX_ATTEMPTS } = RATE_LIMIT_SETTINGS;

console.log("\n1. Failures accumulate until the limit\n");

resetRateLimiterForTests();
const keys = ["email:someone@example.com", "ip:203.0.113.1"];

check("a fresh key is allowed", checkSignInAllowed(keys).allowed);

for (let i = 0; i < MAX_ATTEMPTS - 1; i += 1) recordFailedSignIn(keys);

check(
  `still allowed after ${MAX_ATTEMPTS - 1} failures`,
  checkSignInAllowed(keys).allowed
);

recordFailedSignIn(keys);

const blocked = checkSignInAllowed(keys);
check(`blocked on failure ${MAX_ATTEMPTS}`, !blocked.allowed);
check(
  "the block reports how long to wait",
  !blocked.allowed && blocked.retryAfterSeconds > 0,
  blocked
);

console.log("\n2. The block follows the account, not just the browser\n");

resetRateLimiterForTests();

// An attacker rotating IPs still trips the per-email counter.
for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
  recordFailedSignIn([`email:victim@example.com`, `ip:198.51.100.${i}`]);
}

check(
  "a rotating IP is still blocked by the email counter",
  !checkSignInAllowed(["email:victim@example.com", "ip:198.51.100.200"]).allowed
);

console.log("\n3. One account's lockout does not lock out another\n");

resetRateLimiterForTests();

for (let i = 0; i < MAX_ATTEMPTS; i += 1) {
  recordFailedSignIn(["email:one@example.com", "ip:203.0.113.9"]);
}

check(
  "the attacked account is blocked",
  !checkSignInAllowed(["email:one@example.com", "ip:203.0.113.9"]).allowed
);
check(
  "a different account from a different address is unaffected",
  checkSignInAllowed(["email:two@example.com", "ip:203.0.113.10"]).allowed
);

console.log("\n4. Success clears the count\n");

resetRateLimiterForTests();

for (let i = 0; i < MAX_ATTEMPTS - 1; i += 1) recordFailedSignIn(keys);
clearSignInAttempts(keys);

check("counters reset after a successful sign-in", checkSignInAllowed(keys).allowed);

for (let i = 0; i < MAX_ATTEMPTS - 1; i += 1) recordFailedSignIn(keys);
check(
  "and the full allowance is available again",
  checkSignInAllowed(keys).allowed
);

console.log(`\n${passed} passed, ${failed} failed\n`);

if (failed > 0) process.exitCode = 1;
