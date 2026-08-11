"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";

import { listMediaAction, type MediaItem } from "@/app/admin/media/actions";
import { buttonStyles } from "@/components/ui/button";
import {
  imageFromDrop,
  useMediaUpload,
} from "@/components/editor/use-media-upload";
import { ACCEPTED_MIME_TYPES } from "@/lib/media-types";

/**
 * A starting point for alt text: "harbour-at-dawn.jpg" -> "harbour at dawn".
 * Easier to correct than to write from nothing, which is the difference
 * between alt text being filled in and being skipped.
 */
function altFromFilename(name: string): string {
  return name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
}

/**
 * Choose an uploaded image from inside the editor - or add a new one.
 *
 * Picking one sets the image source *and* the alt text in a single change,
 * because alt text is the field most likely to be left empty and the library
 * already has a good answer for it. An alt already written by hand is left
 * alone rather than overwritten.
 *
 * Uploading here posts to the same action as the Media screen, so a file added
 * mid-edit is a normal library file: it appears in /admin/media, it can be
 * reused, and it is validated identically.
 */
export function MediaPicker({
  currentAlt,
  initialFile = null,
  onPick,
  onClose,
}: {
  currentAlt: string;
  /**
   * A file dropped onto the image field, staged for upload as though it had
   * been chosen here. Dropping and clicking Upload then behave identically -
   * including asking for alt text - rather than being two different flows.
   */
  initialFile?: File | null;
  /** May set several props at once — src and alt together. */
  onPick: (changes: Record<string, unknown>) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [loading, startLoading] = useTransition();

  useEffect(() => {
    startLoading(async () => setItems(await listMediaAction()));
  }, []);

  const { upload, uploading } = useMediaUpload();

  // A file chosen or dropped but not yet sent — this is the moment to ask for
  // alt text, since it is when the person can actually see what the picture is.
  const [pending, setPending] = useState<File | null>(initialFile);
  const [pendingAlt, setPendingAlt] = useState(() =>
    initialFile ? altFromFilename(initialFile.name) : ""
  );
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function choose(item: MediaItem) {
    onPick({
      src: item.url,
      // Don't clobber alt text someone has already written.
      ...(currentAlt.trim() ? {} : { alt: item.alt }),
    });
    onClose();
  }

  function offer(file: File | null) {
    if (!file) return;
    setError(null);
    setPending(file);
    setPendingAlt(altFromFilename(file.name));
  }

  async function send() {
    if (!pending) return;

    const result = await upload(pending, pendingAlt);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    // Show it in the grid too, so the library stays truthful if the person
    // cancels out of this dialog instead of using the new file.
    setItems((current) => [result.item, ...(current ?? [])]);
    setPending(null);
    choose(result.item);
  }

  return (
    <div
      className="fixed inset-0 z-50 grid place-items-center bg-neutral-900/40 p-4"
      onDragOver={(event) => {
        // Without preventDefault the browser navigates away to the dropped
        // file, losing unsaved editor state.
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        // Same reason as the image field: crossing onto a child must not read
        // as leaving the dialog.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        offer(imageFromDrop(event.dataTransfer));
      }}
    >
      <div
        className={`flex max-h-[80vh] w-full max-w-2xl flex-col rounded-xl border bg-white shadow-lg ${
          dragging ? "border-neutral-900 ring-4 ring-neutral-900/10" : "border-neutral-200"
        }`}
      >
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
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_MIME_TYPES}
            className="hidden"
            onChange={(event) => {
              offer(event.target.files?.[0] ?? null);
              // Clear it so choosing the same file twice still fires onChange.
              event.target.value = "";
            }}
          />

          {pending ? (
            <div className="mb-5 rounded-lg border border-neutral-300 bg-neutral-50 p-4">
              <p className="text-sm font-medium text-neutral-900">
                {pending.name}
              </p>
              <label
                htmlFor="upload-alt"
                className="mt-3 block text-xs font-medium text-neutral-600"
              >
                Describe this image
              </label>
              <input
                id="upload-alt"
                type="text"
                value={pendingAlt}
                autoFocus
                onChange={(event) => setPendingAlt(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault();
                    void send();
                  }
                }}
                placeholder="A loaded truck leaving the depot at dawn"
                maxLength={300}
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-neutral-900 focus:ring-2 focus:ring-neutral-900/10"
              />
              <p className="mt-1.5 text-xs text-neutral-500">
                Read aloud by screen readers, and shown if the image fails to
                load. Optional, but this is the easiest moment to write it.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={uploading}
                  className="rounded-lg bg-neutral-900 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-neutral-700 disabled:opacity-60"
                >
                  {uploading ? "Uploading…" : "Upload and use"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPending(null);
                    setError(null);
                  }}
                  disabled={uploading}
                  className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs text-neutral-700 transition-colors hover:bg-neutral-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mb-5 flex w-full flex-col items-center rounded-lg border border-dashed border-neutral-300 px-4 py-6 text-center transition-colors hover:border-neutral-400 hover:bg-neutral-50"
            >
              <span className="text-sm font-medium text-neutral-800">
                Upload an image
              </span>
              <span className="mt-1 text-xs text-neutral-500">
                Click to choose, or drop a file anywhere on this dialog
              </span>
            </button>
          )}

          {error ? (
            <p
              role="alert"
              className="mb-5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </p>
          ) : null}

          {items === null || loading ? (
            <p className="text-sm text-neutral-500">Loading…</p>
          ) : items.length === 0 ? (
            <p className="py-4 text-center text-sm text-neutral-500">
              Nothing in the library yet. The first image you upload appears
              here and in{" "}
              <Link href="/admin/media" target="_blank" className="underline">
                Media
              </Link>
              .
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => choose(item)}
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
