import "server-only";

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Writing `.env.local` during installation.
 *
 * The installer owns a handful of keys and must leave everything else in the
 * file exactly as it found it. Someone may already have put values there by
 * hand before running the installer, and silently discarding them would be a
 * data loss the operator has no way to notice.
 */

const ENV_PATH = path.join(process.cwd(), ".env.local");

export type DatabaseDetails = {
  host: string;
  port: string;
  database: string;
  user: string;
  password: string;
};

/**
 * Build a PostgreSQL connection URL from typed-in parts.
 *
 * `encodeURIComponent` on the password is the whole reason this function
 * exists: a password containing `@`, `:` or `/` produces a URL that parses
 * into something else entirely, and that failure looks like "wrong password"
 * rather than "wrong encoding" — which is exactly the kind of hour nobody
 * should have to spend during an install.
 */
export function buildDatabaseUrl(details: DatabaseDetails): string {
  const user = encodeURIComponent(details.user);
  const password = encodeURIComponent(details.password);
  const host = details.host.trim();
  const port = details.port.trim();
  const database = encodeURIComponent(details.database.trim());

  return `postgresql://${user}:${password}@${host}:${port}/${database}?schema=public`;
}

/**
 * Set keys in `.env.local`, preserving every other line.
 *
 * Comments, blank lines and unrelated keys survive. A key that already exists
 * is replaced in place rather than appended, so the file cannot end up with
 * two definitions of the same variable and a value that depends on parse order.
 */
export async function writeEnvKeys(
  values: Record<string, string>
): Promise<void> {
  let existing = "";

  try {
    existing = await readFile(ENV_PATH, "utf8");
  } catch {
    // No file yet: a fresh install. Starting from empty is correct.
  }

  const lines = existing.length > 0 ? existing.split(/\r?\n/) : [];
  const remaining = new Map(Object.entries(values));

  const updated = lines.map((line) => {
    const match = /^\s*([A-Z0-9_]+)\s*=/.exec(line);
    if (!match) return line;

    const key = match[1];
    if (!remaining.has(key)) return line;

    const value = remaining.get(key)!;
    remaining.delete(key);
    return `${key}=${quote(value)}`;
  });

  if (remaining.size > 0) {
    if (updated.length > 0 && updated[updated.length - 1]?.trim() !== "") {
      updated.push("");
    }
    updated.push("# Written by the installer");
    for (const [key, value] of remaining) {
      updated.push(`${key}=${quote(value)}`);
    }
  }

  await writeFile(ENV_PATH, `${updated.join("\n").replace(/\n+$/, "")}\n`, {
    encoding: "utf8",
    // Owner read/write only. The file holds the database password and, if one
    // was given, an API key. Ignored on Windows, which is why it is not the
    // only protection - the file also sits outside anything Next.js serves.
    mode: 0o600,
  });
}

/** Double quotes, so a value containing `#` or spaces survives a re-read. */
function quote(value: string): string {
  return `"${value.replace(/(["\\])/g, "\\$1")}"`;
}

export function envFilePath(): string {
  return ENV_PATH;
}
