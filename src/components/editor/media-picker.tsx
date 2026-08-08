"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";

import { listMediaAction, type MediaItem } from "@/app/admin/media/actions";
import { buttonStyles } from "@/components/ui/button";

/**
 * Choose an uploaded image from inside the editor.
 *
 * Picking one sets the image source *and* the alt text in a single change,
 * because alt text is the field most likely to be left empty and the library
 * already has a good answer for it. An alt already written by hand is left
 * alone rather than overwritten.
 */
export function MediaPicker({
  currentAlt,
  onPick,
  onClose,
}: {
  currentAlt: string;
  /** May set several props at once — src and alt together. */
  onPick: (changes: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [loading, startLoading] = useTransition();

  useEffect(() => {
    startLoading(async () => setItems(await listMediaAction()));
  }, []);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-neutral-900/40 p-4">
      <div className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-xl border border-neutral-200 bg-white shadow-lg">
        <header className="flex items-center justify-between border-b border-neutral-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-neutral-900">
            Choose an image
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-7 place-items-center rounded text-neutral-500 transition-colors hover:bg-neutral-100"
          >
            ✕
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5">
          {items === null || loading ? (
            <p className="text-sm text-neutral-500">Loading…</p>
          ) : items.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-neutral-800">No images yet.</p>
              <Link
                href="/admin/media"
                target="_blank"
                className={`${buttonStyles.secondary} mt-4`}
              >
                Upload one in Media
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onPick({
                      src: item.url,
                      // Don't clobber alt text someone has already written.
                      ...(currentAlt.trim() ? {} : { alt: item.alt }),
                    });
                    onClose();
                  }}
                  className="overflow-hidden rounded-lg border border-neutral-200 text-left transition-colors hover:border-neutral-400"
                >
                  <span className="grid aspect-video place-items-center bg-neutral-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.url}
                      alt={item.alt || item.filename}
                      className="max-h-full max-w-full object-contain"
                    />
                  </span>
                  <span className="block truncate px-2 py-1.5 text-xs text-neutral-600">
                    {item.filename}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-neutral-200 px-5 py-3.5">
          <Link
            href="/admin/media"
            target="_blank"
            className="text-xs text-neutral-500 underline"
          >
            Manage media
          </Link>
          <button type="button" onClick={onClose} className={buttonStyles.secondary}>
            Cancel
          </button>
        </footer>
      </div>
    </div>
  );
}
