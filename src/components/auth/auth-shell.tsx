import type { ReactNode } from "react";

import { Icon } from "@/components/ui/icon";

/** Shared frame for the sign-in and setup screens. */
export function AuthShell({
  title,
  description,
  children,
  footer,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <main className="grid min-h-screen place-items-center bg-neutral-50 px-6 py-12">
      <div className="w-full max-w-sm">
        <div className="mb-7 flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-neutral-900 text-white">
            <Icon name="ai" className="size-4" />
          </span>
          <span className="text-sm font-semibold tracking-tight">AI CMS</span>
        </div>

        <h1 className="text-xl font-semibold tracking-tight text-neutral-900">
          {title}
        </h1>
        {description ? (
          <p className="mt-1.5 text-sm text-neutral-500">{description}</p>
        ) : null}

        <div className="mt-6">{children}</div>

        {footer ? <div className="mt-6 text-sm text-neutral-500">{footer}</div> : null}
      </div>
    </main>
  );
}
