import "server-only";

import { spawn } from "node:child_process";
import path from "node:path";

import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";

/**
 * Running the install against a database this process does not yet know about.
 *
 * This is the heart of the "option A" decision. Next.js reads `process.env` at
 * startup, so the running server cannot see the `DATABASE_URL` the installer
 * has only just written. Rather than making the app's database client lazy —
 * and turning `db` from a value into something with a hidden getter — the
 * installer simply **brings its own client**, built from the credentials the
 * operator just typed.
 *
 * Nothing here touches the singleton in `lib/db.ts`. The restart at the end of
 * the wizard is therefore the only restart, and it happens after every write
 * has already succeeded.
 */

/**
 * A Prisma client for one install, disconnected when done.
 *
 * Not cached on `globalThis` like the app's client: this one is deliberately
 * short-lived, and caching it would leave the pre-install connection pool
 * around after the credentials it was built from are gone.
 */
export async function withInstallerClient<T>(
  connectionString: string,
  work: (client: PrismaClient) => Promise<T>
): Promise<T> {
  const client = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    log: ["error"],
  });

  try {
    return await work(client);
  } finally {
    await client.$disconnect();
  }
}

export type CommandResult = {
  ok: boolean;
  /** stdout and stderr interleaved, as the operator would have seen them. */
  output: string;
};

/**
 * Run the Prisma CLI with an explicit DATABASE_URL.
 *
 * `prisma` is a runtime dependency rather than a dev one precisely so this
 * works in a production install, where devDependencies are absent.
 *
 * The CLI is invoked through `process.execPath` — the Node binary already
 * running — rather than through a shell. That avoids `.cmd` versus shell-script
 * differences between Windows and Linux, and it means no part of a typed-in
 * password is ever handed to a shell for interpretation.
 */
export async function runPrismaCommand(
  args: string[],
  databaseUrl: string
): Promise<CommandResult> {
  const cli = path.join(process.cwd(), "node_modules", "prisma", "build", "index.js");

  return new Promise((resolve) => {
    const child = spawn(process.execPath, [cli, ...args], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        // The child's own environment wins: prisma.config.ts loads .env.local
        // with dotenv, which does not override variables that are already set.
        DATABASE_URL: databaseUrl,
      },
    });

    let output = "";
    const collect = (chunk: Buffer) => {
      output += chunk.toString();
    };

    child.stdout.on("data", collect);
    child.stderr.on("data", collect);

    child.on("error", (error) => {
      resolve({
        ok: false,
        output: `Could not start the Prisma CLI: ${error.message}`,
      });
    });

    child.on("close", (code) => {
      resolve({ ok: code === 0, output: redact(output, databaseUrl) });
    });
  });
}

/**
 * Keep the password out of anything shown to the browser or written to a log.
 *
 * Prisma echoes the datasource URL on several code paths, and the installer
 * shows command output verbatim so failures are diagnosable. Those two facts
 * together would print the database password on screen.
 */
function redact(output: string, databaseUrl: string): string {
  let safe = output;

  try {
    const url = new URL(databaseUrl);
    if (url.password) {
      safe = safe.split(url.password).join("********");
      safe = safe.split(encodeURIComponent(url.password)).join("********");
    }
  } catch {
    // An unparseable URL has no password to hide.
  }

  return safe.replace(/:\/\/([^:@/\s]+):[^@\s]+@/g, "://$1:********@");
}
