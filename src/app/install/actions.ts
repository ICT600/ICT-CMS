"use server";

import { hashPassword } from "@/lib/auth/password";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/policy";
import { CMS_VERSION, isInstalled } from "@/lib/installation";
import {
  buildDatabaseUrl,
  writeEnvKeys,
  type DatabaseDetails,
} from "@/lib/install/env-file";
import { runPrismaCommand, withInstallerClient } from "@/lib/install/runner";
import {
  checkRequirements,
  requirementsSatisfied,
  type Requirement,
} from "@/lib/install/requirements";
import { normaliseSiteUrl, slugify } from "@/lib/validation";

/**
 * The installer's Server Actions.
 *
 * These are the only actions in the CMS with no `getActionUser()` guard, and
 * that is not an oversight: there is nobody to be signed in as yet. What
 * protects them instead is `isInstalled()` — **every one of them refuses once
 * an installation exists.** That check is the authorisation, so it comes first
 * in every action, before any input is even read.
 */

const ALREADY_INSTALLED =
  "This CMS is already installed. Nothing here can reinstall or reset it.";

export type RequirementsResult = {
  requirements: Requirement[];
  satisfied: boolean;
};

export async function checkRequirementsAction(): Promise<RequirementsResult> {
  if (await isInstalled()) {
    return {
      requirements: [
        { label: "Installation", ok: false, detail: ALREADY_INSTALLED },
      ],
      satisfied: false,
    };
  }

  const requirements = await checkRequirements();
  return { requirements, satisfied: requirementsSatisfied(requirements) };
}

export type ConnectionResult = { ok: boolean; message: string };

/**
 * Prove the database details work before anything is written anywhere.
 *
 * This runs against a client built from the submitted credentials, so it tests
 * exactly what the install will use — not what this process was started with.
 */
export async function testConnectionAction(
  details: DatabaseDetails
): Promise<ConnectionResult> {
  if (await isInstalled()) return { ok: false, message: ALREADY_INSTALLED };

  const invalid = describeInvalidDatabase(details);
  if (invalid) return { ok: false, message: invalid };

  try {
    return await withInstallerClient(buildDatabaseUrl(details), async (client) => {
      const rows = await client.$queryRaw<{ version: string }[]>`SELECT version()`;
      const version = rows[0]?.version?.split(",")[0] ?? "PostgreSQL";
      return { ok: true, message: `Connected. ${version}` };
    });
  } catch (error) {
    return { ok: false, message: describeDatabaseError(error) };
  }
}

export type InstallInput = {
  database: DatabaseDetails;
  site: { name: string; url: string };
  admin: { name: string; email: string; password: string };
  ai: { model: string; apiKey: string };
};

export type InstallStep = {
  label: string;
  status: "done" | "failed" | "skipped";
  detail?: string;
};

export type InstallResult = {
  ok: boolean;
  steps: InstallStep[];
  message?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Run the installation.
 *
 * Ordered so that **everything that can fail cheaply fails before anything is
 * written.** Connection first, then the file, then migrations, then rows. A
 * failure part-way leaves a state you can re-run rather than a half-migrated
 * database with a `.env.local` pointing at it — the installer refuses only
 * once the `Installation` row exists, and that row is written last.
 */
export async function runInstallAction(
  input: InstallInput
): Promise<InstallResult> {
  if (await isInstalled()) {
    return { ok: false, steps: [], message: ALREADY_INSTALLED };
  }

  const steps: InstallStep[] = [];
  const fail = (label: string, detail: string): InstallResult => {
    steps.push({ label, status: "failed", detail });
    return { ok: false, steps, message: detail };
  };

  // --- validate everything up front -------------------------------------
  const invalidDatabase = describeInvalidDatabase(input.database);
  if (invalidDatabase) return fail("Check the details", invalidDatabase);

  const siteName = input.site.name.trim();
  if (!siteName) return fail("Check the details", "Give your website a name.");

  const siteUrl = normaliseSiteUrl(input.site.url);
  if (!siteUrl.ok) return fail("Check the details", siteUrl.error);

  const email = input.admin.email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    return fail("Check the details", "Enter a valid email address.");
  }

  if (input.admin.password.length < MIN_PASSWORD_LENGTH) {
    return fail(
      "Check the details",
      `The administrator password needs at least ${MIN_PASSWORD_LENGTH} characters.`
    );
  }

  const apiKey = input.ai.apiKey.trim();
  if (apiKey && !apiKey.startsWith("sk-ant-")) {
    return fail(
      "Check the details",
      "That does not look like an Anthropic API key. Leave it blank to skip — the CMS installs and runs without one."
    );
  }

  const databaseUrl = buildDatabaseUrl(input.database);

  // --- 1. connection ------------------------------------------------------
  try {
    await withInstallerClient(databaseUrl, async (client) => {
      await client.$queryRaw`SELECT 1`;
    });
    steps.push({ label: "Connect to PostgreSQL", status: "done" });
  } catch (error) {
    return fail("Connect to PostgreSQL", describeDatabaseError(error));
  }

  // --- 2. write .env.local ------------------------------------------------
  try {
    await writeEnvKeys({
      DATABASE_URL: databaseUrl,
      AI_MODEL: input.ai.model,
      NEXT_PUBLIC_APP_URL: siteUrl.value ?? "http://localhost:3000",
    });
    steps.push({ label: "Write .env.local", status: "done" });
  } catch (error) {
    console.error("writeEnvKeys failed:", error);
    return fail(
      "Write .env.local",
      "Could not write .env.local. The account running Node needs write access to the project directory."
    );
  }

  // --- 3. migrations ------------------------------------------------------
  const migrate = await runPrismaCommand(["migrate", "deploy"], databaseUrl);

  if (!migrate.ok) {
    return fail("Create the database tables", migrate.output.trim());
  }
  steps.push({ label: "Create the database tables", status: "done" });

  // --- 4. content rows ----------------------------------------------------
  try {
    await withInstallerClient(databaseUrl, async (client) => {
      if ((await client.user.count()) > 0) {
        throw new Error(
          "This database already contains accounts. Point the installer at an empty database, or sign in instead."
        );
      }

      await client.user.create({
        data: {
          email,
          name: input.admin.name.trim() || null,
          passwordHash: await hashPassword(input.admin.password),
        },
      });

      await client.project.create({
        data: {
          name: siteName,
          slug: slugify(siteName) || "my-website",
          siteUrl: siteUrl.value,
        },
      });

      if (apiKey) {
        await client.aiSetting.create({
          data: { id: "default", provider: "anthropic", model: input.ai.model, apiKey },
        });
      }

      // Last. This row is the lock, so it must not exist unless everything
      // above succeeded — otherwise a failed install bars its own retry.
      await client.installation.create({
        data: { id: "default", cmsVersion: CMS_VERSION },
      });
    });

    steps.push({ label: "Create your account and website", status: "done" });
    steps.push({
      label: "Save the AI key",
      status: apiKey ? "done" : "skipped",
      detail: apiKey ? undefined : "No key given — add one later in Settings → AI.",
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not write the first records.";
    console.error("runInstallAction failed:", error);
    return fail("Create your account and website", message);
  }

  return { ok: true, steps };
}

function describeInvalidDatabase(details: DatabaseDetails): string | null {
  if (!details.host.trim()) return "Enter the database host.";
  if (!details.database.trim()) return "Enter the database name.";
  if (!details.user.trim()) return "Enter the database user.";

  const port = Number(details.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return "The port must be a number between 1 and 65535.";
  }

  return null;
}

/**
 * Turn a driver error into something an operator can act on.
 *
 * The raw errors are accurate and unhelpful: "ECONNREFUSED" does not tell
 * somebody that PostgreSQL is not running.
 */
function describeDatabaseError(error: unknown): string {
  const raw = collectErrorText(error);

  if (/ECONNREFUSED/i.test(raw)) {
    return "Nothing is listening on that host and port. Is PostgreSQL running?";
  }
  if (/ENOTFOUND|EAI_AGAIN/i.test(raw)) {
    return "That host could not be found. Check the hostname.";
  }
  if (/password authentication failed|SASL|28P01/i.test(raw)) {
    return "The user or password was rejected by PostgreSQL.";
  }
  if (/does not exist|3D000/i.test(raw)) {
    return "That database does not exist. Create it first, then try again.";
  }
  if (/ETIMEDOUT|timeout/i.test(raw)) {
    return "The connection timed out. Check the host, port and any firewall.";
  }

  // Nothing matched: show the first line only. The full Prisma error is a
  // wall of generated code that helps nobody standing at an install screen.
  return `Could not connect: ${raw.split("\n").find((line) => line.trim()) ?? raw}`;
}

/**
 * Every message in the error chain, flattened.
 *
 * Prisma wraps driver errors, so the part that says *why* — `ECONNREFUSED`,
 * `28P01` — is usually two levels down while the outer message says only
 * "Invalid `prisma.$queryRaw()` invocation". Matching on the outer message
 * alone silently falls through to the unhelpful default.
 */
function collectErrorText(error: unknown, depth = 0): string {
  if (depth > 4 || typeof error !== "object" || error === null) {
    return String(error ?? "");
  }

  const record = error as {
    message?: unknown;
    code?: unknown;
    cause?: unknown;
    meta?: { driverAdapterError?: unknown };
  };

  return [
    typeof record.message === "string" ? record.message : "",
    typeof record.code === "string" ? record.code : "",
    collectErrorText(record.cause, depth + 1),
    collectErrorText(record.meta?.driverAdapterError, depth + 1),
  ]
    .filter(Boolean)
    .join(" | ");
}
