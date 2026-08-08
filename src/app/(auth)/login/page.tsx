import { redirect } from "next/navigation";
import type { Metadata } from "next";

import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";
import { getCurrentUser, hasAnyUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage(props: PageProps<"/login">) {
  // Nobody exists yet: setup is the only thing that can succeed here.
  if (!(await hasAnyUser())) redirect("/setup");

  if (await getCurrentUser()) redirect("/admin");

  const params = await props.searchParams;
  const next = typeof params.next === "string" ? params.next : "";

  return (
    <AuthShell title="Sign in" description="Manage your website's content.">
      <LoginForm next={next} />
    </AuthShell>
  );
}
