import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * A single shared PrismaClient for the whole application.
 *
 * Why a driver adapter?
 * Prisma 7 removed the old bundled query engine. You now hand Prisma a real
 * PostgreSQL driver (`pg`, wrapped by PrismaPg) and Prisma uses it to talk to
 * the database. Without an adapter the client refuses to start.
 *
 * Why a singleton?
 * Each `new PrismaClient()` opens its own pool of PostgreSQL connections.
 * In development Next.js hot-reloads modules on every file save, so creating
 * the client at module scope would spawn a new pool on each reload until
 * PostgreSQL refuses new connections. Caching it on `globalThis` survives
 * hot reloads, so we keep exactly one pool.
 *
 * Import this everywhere instead of constructing PrismaClient yourself:
 *   import { db } from "@/lib/db";
 *
 * This module is SERVER-ONLY. Never import it from a "use client" component -
 * it holds the database credentials.
 */

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Run the installer at /install, or copy .env.example to .env.local and fill it in."
    );
  }

  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

/**
 * Built on first use, not on import.
 *
 * This matters for exactly one situation, and it is the most important one the
 * product has: a fresh unzip with no `.env.local`. Constructing at import time
 * meant that merely *loading* any module that touches the database threw — so
 * `/install`, the page whose entire job is to write `.env.local`, could not
 * render without the file it exists to create. The installer was unreachable
 * on precisely the installations it was built for.
 *
 * A Proxy rather than a `getDb()` function so that every existing call site
 * keeps working unchanged, and so `db` stays a value rather than something
 * each caller has to remember to invoke.
 */
export const db = new Proxy({} as ReturnType<typeof createPrismaClient>, {
  get(_target, property, receiver) {
    const client = (globalForPrisma.prisma ??= createPrismaClient());
    const value = Reflect.get(client, property, receiver);
    return typeof value === "function" ? value.bind(client) : value;
  },
});
