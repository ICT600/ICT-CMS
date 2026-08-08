import Link from "next/link";

/**
 * Temporary public home page.
 *
 * The real public site renders pages from the database via a catch-all route.
 * Until that exists, this is a placeholder that points at the admin panel.
 */
export default function Home() {
  return (
    <main className="grid min-h-screen place-items-center bg-neutral-50 px-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900">
          AI CMS
        </h1>
        <p className="mt-2 text-sm text-neutral-500">
          The public site is not built yet.
        </p>
        <Link
          href="/admin"
          className="mt-6 inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700"
        >
          Open dashboard
        </Link>
      </div>
    </main>
  );
}
