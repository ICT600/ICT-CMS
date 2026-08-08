"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { ADMIN_NAV, isActiveNav } from "@/components/admin/nav-items";
import { Icon } from "@/components/ui/icon";

/**
 * The left navigation.
 *
 * This is a Client Component ("use client") because it needs `usePathname` to
 * know which link to highlight - and hooks only run in the browser. It is the
 * only interactive piece of the admin shell; everything around it stays a
 * Server Component so it can talk to the database directly.
 */
export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-neutral-200 bg-white md:flex">
      <div className="flex h-14 items-center gap-2.5 border-b border-neutral-200 px-5">
        <span className="grid size-7 place-items-center rounded-md bg-neutral-900 text-white">
          <Icon name="ai" className="size-4" />
        </span>
        <span className="text-sm font-semibold tracking-tight">AI CMS</span>
      </div>

      <nav className="flex-1 space-y-0.5 p-3">
        {ADMIN_NAV.map((item) => {
          const active = isActiveNav(item.href, pathname);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                active
                  ? "bg-neutral-100 font-medium text-neutral-900"
                  : "text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900"
              }`}
            >
              <Icon name={item.icon} className="size-4 shrink-0" />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-neutral-200 p-3">
        <Link
          href="/"
          className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-neutral-600 transition-colors hover:bg-neutral-50 hover:text-neutral-900"
        >
          <Icon name="external" className="size-4 shrink-0" />
          View site
        </Link>
      </div>
    </aside>
  );
}

/** Narrow-screen fallback: the same links as a scrollable strip. */
export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav className="flex gap-1 overflow-x-auto border-b border-neutral-200 bg-white px-3 py-2 md:hidden">
      {ADMIN_NAV.map((item) => {
        const active = isActiveNav(item.href, pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`shrink-0 rounded-lg px-3 py-1.5 text-sm transition-colors ${
              active
                ? "bg-neutral-100 font-medium text-neutral-900"
                : "text-neutral-600 hover:bg-neutral-50"
            }`}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
