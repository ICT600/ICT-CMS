/**
 * Password policy, shared by both sides.
 *
 * Free of `server-only` and of `node:crypto` on purpose: the setup form runs
 * in the browser and needs to state the rule it is enforcing. The hashing
 * itself stays in `password.ts`, which imports this — so there is still one
 * definition of the minimum.
 */

/**
 * Ten characters.
 *
 * A length floor rather than a character-class rule: forced symbols and digits
 * push people toward short, mangled passwords they then reuse, while length is
 * what actually costs an attacker.
 */
export const MIN_PASSWORD_LENGTH = 10;
