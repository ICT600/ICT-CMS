"use client";

import { Card } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";

/**
 * Error boundary for the admin area.
 *
 * If any /admin page throws - most likely because PostgreSQL is unreachable -
 * Next.js renders this instead of a blank screen. Must be a Client Component:
 * it needs an onClick handler for the retry button.
 */
export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <Card className="mx-auto max-w-xl p-8">
      <div className="flex items-start gap-3">
        <span className="mt-0.5 text-red-600">
          <Icon name="alert" className="size-5" />
        </span>
        <div className="min-w-0">
          <h1 className="text-base font-semibold text-neutral-900">
            Something went wrong
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            This page could not be loaded. The most common cause is that the
            database is unreachable.
          </p>

          <ul className="mt-4 space-y-1.5 text-sm text-neutral-600">
            <li>
              Check PostgreSQL is running:{" "}
              <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs">
                Get-Service postgresql-x64-18
              </code>
            </li>
            <li>
              Check{" "}
              <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs">
                DATABASE_URL
              </code>{" "}
              in{" "}
              <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs">
                .env.local
              </code>
            </li>
            <li>
              Verify the connection:{" "}
              <code className="rounded bg-neutral-100 px-1.5 py-0.5 font-mono text-xs">
                npm run db:test
              </code>
            </li>
          </ul>

          <p className="mt-4 rounded-lg bg-neutral-50 p-3 font-mono text-xs break-words text-neutral-500">
            {error.message}
          </p>

          <button
            type="button"
            onClick={reset}
            className="mt-5 rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700"
          >
            Try again
          </button>
        </div>
      </div>
    </Card>
  );
}
