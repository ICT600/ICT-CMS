import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { SetupForm } from "@/components/auth/setup-form";
import { hasAnyUser } from "@/lib/auth/session";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Set up" };

/**
 * First run.
 *
 * Closed the moment an account exists — otherwise it would be a public "make
 * yourself an administrator" form. The action enforces this too; this redirect
 * is only so nobody is shown a form that cannot work.
 */
export default async function SetupPage() {
  if (await hasAnyUser()) redirect("/login");

  const needsProject = (await db.project.count()) === 0;

  return (
    <AuthShell
      title="Welcome to AI CMS"
      description={
        needsProject
          ? "Create your administrator account and your website."
          : "Create your administrator account."
      }
    >
      <SetupForm needsProject={needsProject} />
    </AuthShell>
  );
}
