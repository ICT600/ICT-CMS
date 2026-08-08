import "server-only";

import {
  randomBytes,
  scrypt,
  timingSafeEqual,
  type BinaryLike,
  type ScryptOptions,
} from "node:crypto";

/**
 * Password hashing.
 *
 * scrypt from Node's own crypto, rather than a bcrypt or argon2 package. It is
 * memory-hard, it is what Node ships, and it needs no native build step —
 * which on Windows is a real consideration. The stored format below carries
 * its own parameters, so if these ever change, existing hashes stay verifiable.
 *
 * Stored as:  scrypt$N$r$p$<salt hex>$<hash hex>
 */

// ~64 MB of memory per hash at N=16384, r=8. Slow enough to make guessing
// expensive, fast enough that signing in does not feel broken.
const N = 16384;
const R = 8;
const P = 1;
const KEY_LENGTH = 64;
const SALT_BYTES = 16;
// Node's default maxmem is below what these parameters need.
const MAX_MEM = 256 * 1024 * 1024;

/**
 * `promisify(scrypt)` is typed without the options overload, so it silently
 * loses N/r/p. Wrapping it by hand keeps the parameters and the types.
 */
function scryptAsync(
  password: BinaryLike,
  salt: BinaryLike,
  keylen: number,
  options: ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keylen, options, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES);

  const derived = await scryptAsync(password, salt, KEY_LENGTH, {
    N,
    r: R,
    p: P,
    maxmem: MAX_MEM,
  });

  return ["scrypt", N, R, P, salt.toString("hex"), derived.toString("hex")].join(
    "$"
  );
}

/**
 * Check a password against a stored hash.
 *
 * Returns false rather than throwing on a malformed stored value: a corrupt
 * row should fail the sign-in, not crash the route.
 */
export async function verifyPassword(
  password: string,
  stored: string
): Promise<boolean> {
  const parts = stored.split("$");

  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const [, nRaw, rRaw, pRaw, saltHex, hashHex] = parts;
  const n = Number(nRaw);
  const r = Number(rRaw);
  const p = Number(pRaw);

  if (!Number.isFinite(n) || !Number.isFinite(r) || !Number.isFinite(p)) {
    return false;
  }

  let expected: Buffer;
  let actual: Buffer;

  try {
    expected = Buffer.from(hashHex, "hex");
    if (expected.length === 0) return false;

    actual = await scryptAsync(password, Buffer.from(saltHex, "hex"), expected.length, {
      N: n,
      r,
      p,
      maxmem: MAX_MEM,
    });
  } catch {
    return false;
  }

  if (expected.length !== actual.length) return false;

  // Constant-time: a plain === would leak how much of the hash matched
  // through how long the comparison took.
  return timingSafeEqual(expected, actual);
}
