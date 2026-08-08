import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-neutral-50 px-6">
      <div className="text-center">
        <p className="font-mono text-sm text-neutral-400">404</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight text-neutral-900">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-neutral-500">
          This page does not exist, or it has not been published yet.
        </p>
        <Link
          href="/"
          className="mt-6 inline-block rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-neutral-700"
        >
          Go to the homepage
        </Link>
      </div>
    </main>
  );
}
