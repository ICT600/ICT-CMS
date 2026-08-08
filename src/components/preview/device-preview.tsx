"use client";

import { useState } from "react";

/**
 * Desktop / tablet / mobile preview.
 *
 * The iframe is the mechanism, not an implementation detail: it gives the page
 * its own viewport, so narrowing it actually crosses Tailwind's breakpoints.
 * What you see here is what a device of that width shows.
 */

export const DEVICES = {
  desktop: { label: "Desktop", width: null, hint: "Full width" },
  tablet: { label: "Tablet", width: 768, hint: "768px" },
  mobile: { label: "Mobile", width: 390, hint: "390px" },
} as const;

export type DeviceName = keyof typeof DEVICES;

export function DevicePreview({ src }: { src: string }) {
  const [device, setDevice] = useState<DeviceName>("desktop");
  const width = DEVICES[device].width;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center justify-center gap-1 border-b border-neutral-200 bg-neutral-100 px-4 py-2">
        {(Object.keys(DEVICES) as DeviceName[]).map((name) => {
          const active = name === device;
          return (
            <button
              key={name}
              type="button"
              onClick={() => setDevice(name)}
              aria-pressed={active}
              title={DEVICES[name].hint}
              className={`rounded-lg px-3 py-1.5 text-sm transition-colors ${
                active
                  ? "bg-white font-medium text-neutral-900 shadow-sm"
                  : "text-neutral-600 hover:bg-neutral-200"
              }`}
            >
              {DEVICES[name].label}
            </button>
          );
        })}
        <span className="ml-2 hidden text-xs text-neutral-500 sm:inline">
          {DEVICES[device].hint}
        </span>
      </div>

      <div className="flex flex-1 justify-center overflow-auto bg-neutral-200 p-4">
        <iframe
          // Remounting on device change restarts the page at its natural
          // scroll position, which is what you want when checking a layout.
          key={device}
          src={src}
          title="Page preview"
          className="h-full w-full rounded-lg border border-neutral-300 bg-white shadow-sm"
          style={width ? { width, maxWidth: "100%", flex: "none" } : undefined}
        />
      </div>
    </div>
  );
}
