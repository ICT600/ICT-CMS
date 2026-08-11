import Link from "next/link";
import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { InstallWizard } from "@/components/install/install-wizard";
import { Icon } from "@/components/ui/icon";
import { DEFAULT_MODEL, SUPPORTED_MODELS } from "@/lib/ai/provider";
import { getInstallation } from "@/lib/installation";

export const metadata: Metadata = { title: "Install" };

/**
 * The installation entry point.
 *
 * Phase 22 builds the *lock*; Phase 23 builds the wizard behind it. Until then
 * this page does one job and does it honestly: say whether this deployment is
 * already installed.
 *
 * **A refusal screen, not a redirect.** Silently bouncing an operator to
 * /login leaves them guessing whether the installer is missing, broken, or
 * already done. Saying "installation already completed", with the date and
 * version, answers the question they actually had.
 *
 * Public by design — it must be reachable before anyone can sign in. It is
 * also read-only: nothing here can reset or reinstall anything, which is why
 * being public costs nothing.
 */
export const dynamic = "force-dynamic";

export default async function InstallPage() {
  const state = await getInstallation();

  if (state.installed) {
    return (
      <AuthShell
        title="Installation already completed"
        description="This CMS is set up. Nothing here can reinstall or reset it."
      >
        <dl className="space-y-3 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-neutral-500">Installed</dt>
            <dd className="text-neutral-800">
              {state.installedAt?.toLocaleDateString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-neutral-500">Version at install</dt>
            <dd className="font-mono text-xs text-neutral-800">
              {state.installedVersion ?? (
                <span className="font-sans text-neutral-500">
                  not recorded
                </span>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-neutral-500">Version running</dt>
            <dd className="font-mono text-xs text-neutral-800">
              {state.runningVersion}
            </dd>
          </div>
        </dl>

        <p className="mt-6 text-sm text-neutral-600">
          To move this site to a different database, change{" "}
          <code className="font-mono text-xs">DATABASE_URL</code> and restart.
          To start over deliberately, drop the database — there is no way to do
          that from a browser, and that is the point.
        </p>

        <Link
          href="/login"
          className="mt-6 inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700"
        >
          Sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <main className="min-h-screen bg-neutral-50 px-6 py-12">
      <div className="mx-auto w-full max-w-xl">
        <div className="mb-8 flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-neutral-900 text-white">
            <Icon name="ai" className="size-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight">
            Install ICT CMS
          </span>
        </div>

        <InstallWizard models={SUPPORTED_MODELS} defaultModel={DEFAULT_MODEL} />
      </div>
    </main>
  );
}
