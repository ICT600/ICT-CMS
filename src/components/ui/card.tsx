import type { ReactNode } from "react";

/**
 * Shared surface primitives for the admin UI.
 *
 * Keeping these in one file means "what a card looks like" is decided once.
 * When we want to change the border colour or corner radius later, there is
 * exactly one place to edit instead of thirty.
 */

export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-xl border border-neutral-200 bg-white ${className}`}
    >
      {children}
    </div>
  );
}

/** A single number with a label - used across the dashboard. */
export function StatCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: number | string;
  hint?: string;
}) {
  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-neutral-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      {hint ? <p className="mt-1 text-xs text-neutral-400">{hint}</p> : null}
    </Card>
  );
}

/** Consistent title block at the top of every admin page. */
export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 max-w-2xl text-sm text-neutral-500">
            {description}
          </p>
        ) : null}
      </div>
      {action}
    </header>
  );
}

/** Shown where a feature exists but has no content yet. */
export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center px-6 py-14 text-center">
      <h2 className="text-base font-medium text-neutral-900">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-neutral-500">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </Card>
  );
}
