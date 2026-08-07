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

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error(
    "DATABASE_URL is not set. Copy .env.example to .env.local and fill it in."
  );
}

function createPrismaClient() {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });
}

const globalForPrisma = globalThis as unknown as {
  prisma: ReturnType<typeof createPrismaClient> | undefined;
};

export const db = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = db;
}
