import "server-only";

import { access, constants, mkdir } from "node:fs/promises";
import path from "node:path";

/**
 * The requirements check on step 1 of the installer.
 *
 * Its purpose is to fail *early and legibly*. Every one of these problems
 * would otherwise surface halfway through the install as an unrelated-looking
 * error — an EACCES from a file write, or a syntax error from a Node version
 * that cannot parse the code it is running.
 */

/** Next.js 16 requires this; the project is built and run on 24. */
const MINIMUM_NODE_MAJOR = 20;
const MINIMUM_NODE_MINOR = 9;

export type Requirement = {
  label: string;
  ok: boolean;
  detail: string;
  /** A failed requirement that does not have to stop the install. */
  advisory?: boolean;
};

function checkNode(): Requirement {
  const raw = process.versions.node;
  const [major = 0, minor = 0] = raw.split(".").map((part) => Number(part));

  const ok =
    major > MINIMUM_NODE_MAJOR ||
    (major === MINIMUM_NODE_MAJOR && minor >= MINIMUM_NODE_MINOR);

  return {
    label: "Node.js version",
    ok,
    detail: ok
      ? `${raw}`
      : `${raw} — this CMS needs ${MINIMUM_NODE_MAJOR}.${MINIMUM_NODE_MINOR} or newer.`,
  };
}

/** Can we write where the installer needs to write? */
async function checkWritable(
  label: string,
  target: string,
  create: boolean
): Promise<Requirement> {
  try {
    if (create) await mkdir(target, { recursive: true });
    await access(target, constants.W_OK);
    return { label, ok: true, detail: "writable" };
  } catch {
    return {
      label,
      ok: false,
      detail: `not writable — the account running Node needs write access to ${target}`,
    };
  }
}

export async function checkRequirements(): Promise<Requirement[]> {
  const root = process.cwd();

  const [projectRoot, uploads] = await Promise.all([
    // .env.local is written here, so this one is not optional.
    checkWritable("Project directory", root, false),
    // Media uploads land here. The CMS installs fine without it and complains
    // later, so it is worth reporting but not worth blocking on.
    checkWritable("Uploads directory", path.join(root, "public", "uploads"), true),
  ]);

  return [
    checkNode(),
    projectRoot,
    { ...uploads, advisory: true },
  ];
}

/** Only non-advisory failures stop the install. */
export function requirementsSatisfied(requirements: Requirement[]): boolean {
  return requirements.every((item) => item.ok || item.advisory);
}
