import "server-only";

import packageJson from "../../package.json";
import { db } from "@/lib/db";

/**
 * Installation state.
 *
 * One row records that this deployment has been set up and with which version
 * of the CMS. Its existence is the lock: `/install` refuses while it is there.
 *
 * **The lock lives in the database, not in a file or an environment variable.**
 * A deployment is defined by the database it points at — that is the whole
 * tenancy model — so a copied directory or a rebuilt container pointed at an
 * existing database is correctly recognised as already installed, while the
 * same code pointed at an empty database is correctly not.
 */

/** The version of the code running right now, from package.json. */
export const CMS_VERSION: string = packageJson.version;

/**
 * What the backfill migration writes for a deployment that predates version
 * tracking. Treated as "no baseline" rather than as a version, so nothing
 * compares against it and reports a spurious upgrade.
 */
export const UNKNOWN_VERSION = "unknown";

export type InstallationState = {
  installed: boolean;
  installedAt: Date | null;
  /** The version recorded at install time — not necessarily the running one. */
  installedVersion: string | null;
  runningVersion: string;
  /** True only when both versions are known and they differ. */
  versionChanged: boolean;
};

/**
 * Is there anywhere to look?
 *
 * On a fresh unzip there is no `.env.local` at all, so there is no database to
 * ask — and asking would throw. Checking first is what lets `/install` render
 * on a machine where nothing has been configured yet.
 */
function hasDatabaseUrl(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

export async function getInstallation(): Promise<InstallationState> {
  // Before the first migration this table does not exist, and this function is
  // called by /install — the one page that has to work on an empty database.
  let row = null;

  if (hasDatabaseUrl()) {
    try {
      row = await db.installation.findUnique({ where: { id: "default" } });
    } catch (error) {
      if (!isMissingTable(error)) throw error;
    }
  }

  const installedVersion =
    row && row.cmsVersion !== UNKNOWN_VERSION ? row.cmsVersion : null;

  return {
    installed: row !== null,
    installedAt: row?.installedAt ?? null,
    installedVersion,
    runningVersion: CMS_VERSION,
    versionChanged:
      installedVersion !== null && installedVersion !== CMS_VERSION,
  };
}

/**
 * PostgreSQL's `undefined_table`. On a brand-new database the migrations have
 * not run, so the Installation table genuinely does not exist yet.
 */
const UNDEFINED_TABLE = "42P01";

/**
 * Is this deployment already set up?
 *
 * Two failure modes that look similar and mean opposite things:
 *
 * - **The table is missing** — nothing has been migrated, so this is a fresh
 *   database and the answer is "no". Anything else would make the installer
 *   refuse to run on precisely the database it exists to install into.
 * - **Anything else** — unreachable, wrong credentials, permission denied. The
 *   answer is "yes". A transient outage must never make a live deployment look
 *   fresh, because the consequence is reinstalling over real content.
 */
export async function isInstalled(): Promise<boolean> {
  // No configuration at all means a fresh unzip, not a locked installation.
  if (!hasDatabaseUrl()) return false;

  try {
    return (await db.installation.count({ where: { id: "default" } })) > 0;
  } catch (error) {
    if (isMissingTable(error)) return false;

    console.error("isInstalled check failed:", error);
    return true;
  }
}

export function isMissingTable(error: unknown): boolean {
  // The code arrives either on the Prisma error or on the driver error it
  // wraps, depending on which layer noticed.
  const candidates = [error, (error as { cause?: unknown } | null)?.cause];

  return candidates.some((candidate) => {
    if (typeof candidate !== "object" || candidate === null) return false;
    const code = (candidate as { code?: unknown }).code;
    if (code === UNDEFINED_TABLE) return true;
    // Prisma's own "table does not exist" code.
    if (code === "P2021") return true;
    const message = (candidate as { message?: unknown }).message;
    return typeof message === "string" && message.includes(UNDEFINED_TABLE);
  });
}

/**
 * Record that installation completed.
 *
 * Uses `create`, not `upsert`, and swallows the duplicate-key error: two
 * concurrent first-run requests must produce one installation, and the loser
 * should not overwrite the winner's `installedAt`.
 */
export async function recordInstallation(): Promise<void> {
  try {
    await db.installation.create({
      data: { id: "default", cmsVersion: CMS_VERSION },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return;
    console.error("recordInstallation failed:", error);
  }
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}
