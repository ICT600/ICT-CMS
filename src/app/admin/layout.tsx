import { MobileNav, Sidebar } from "@/components/admin/sidebar";
import { Topbar } from "@/components/admin/topbar";
import { requireUser } from "@/lib/auth/guard";
import { getCurrentProject } from "@/lib/project";

/**
 * Every /admin/* route is rendered fresh on each request.
 *
 * Without this, Next.js would try to render these pages once at build time and
 * serve that snapshot forever - so the dashboard would show whatever the
 * database contained when you ran `npm run build`. An admin panel must always
 * read live data. This setting applies to every route nested below /admin.
 */
export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  // The real authorisation check. The proxy only redirects on a missing
  // cookie; this validates the session against the database, and every route
  // under /admin inherits it from here.
  const user = await requireUser("/admin");

  const project = await getCurrentProject();

  return (
    <div className="min-h-screen bg-neutral-50">
      <Sidebar />
      <div className="flex min-h-screen flex-col md:pl-60">
        <Topbar projectName={project?.name ?? null} user={user} />
        <MobileNav />
        <main className="flex-1 px-6 py-8 lg:px-10">{children}</main>
      </div>
    </div>
  );
}
