import Link from "next/link";

import { Icon } from "@/components/ui/icon";

/**
 * The bar above the content area. Server Component - it only renders what the
 * layout hands it, so there is no reason to ship it to the browser.
 */
export function Topbar({ projectName }: { projectName: string | null }) {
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

      <Link
        href="/"
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-200 px-3 py-1.5 text-sm text-neutral-700 transition-colors hover:bg-neutral-50"
      >
        <Icon name="external" className="size-3.5" />
        View site
      </Link>
    </header>
  );
}
