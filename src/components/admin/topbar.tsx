import Link from "next/link";

import { logoutAction } from "@/app/(auth)/actions";
import { Icon } from "@/components/ui/icon";
import type { SessionUser } from "@/lib/auth/session";

/**
 * The bar above the content area. Server Component — it only renders what the
 * layout hands it, so there is no reason to ship it to the browser.
 *
 * Sign out is a plain form posting to a Server Action rather than a link:
 * it changes state, and a GET that changes state can be triggered by anything
 * that fetches a URL.
 */
export function Topbar({
  projectName,
  user,
}: {
  projectName: string | null;
  user: SessionUser;
}) {
  return (
    <header className="sticky top-0 z-10 flex h-14 items-center justify-between gap-4 border-b border-neutral-200 bg-white/90 px-6 backdrop-blur">
      <div className="min-w-0">
        {projectName ? (
          <p className="truncate text-sm font-medium text-neutral-900">
            {projectName}
          </p>
        ) : (
          <p className="text-sm text-neutral-500">No project configured</p>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <span
          title={user.email}
          className="hidden max-w-[14rem] truncate text-sm text-neutral-500 sm:block"
        >
          {user.name || user.email}
        </span>

        <Link
          href="/"
          target="_blank"
          className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
        >
          <Icon name="external" className="size-3.5" />
          View site
        </Link>

        <form action={logoutAction}>
          <button
            type="submit"
            className="rounded-lg border border-neutral-200 px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
          >
            Sign out
          </button>
        </form>
      </div>
    </header>
  );
}
