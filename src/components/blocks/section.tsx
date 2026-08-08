import type { ReactNode } from "react";

import type {
  Alignment,
  Background,
  Padding,
  Visibility,
} from "@/lib/blocks/schema";

/**
 * Layout primitives shared by every block.
 *
 * Tailwind scans source files for complete class names, so these have to be
 * full literal strings in a lookup table. Building them by interpolation -
 * `py-${size}` - would compile to nothing, because the class never appears
 * literally in the source for Tailwind to find.
 */

const BACKGROUND_CLASSES: Record<Background, string> = {
  white: "bg-white text-neutral-900",
  neutral: "bg-neutral-50 text-neutral-900",
  dark: "bg-neutral-900 text-white",
  accent: "bg-indigo-600 text-white",
};

const PADDING_CLASSES: Record<Padding, string> = {
  none: "py-0",
  sm: "py-8",
  md: "py-12 sm:py-16",
  lg: "py-16 sm:py-24",
  xl: "py-20 sm:py-32",
};

const ALIGN_CLASSES: Record<Alignment, string> = {
  left: "text-left",
  center: "text-center",
};

/**
 * Per-component visibility, applied by the renderer rather than by each block.
 *
 * Breakpoint-based on purpose: the device preview narrows an iframe's viewport,
 * and media queries are what respond to that. A container-width trick would
 * look right in the preview and behave differently on a real phone.
 */
export const VISIBILITY_CLASSES: Record<Visibility, string> = {
  all: "",
  hideOnMobile: "hidden sm:block",
  mobileOnly: "sm:hidden",
};

export function Section({
  background,
  paddingY,
  align,
  children,
}: {
  background: Background;
  paddingY: Padding;
  align: Alignment;
  children: ReactNode;
}) {
  return (
    <section
      className={`${BACKGROUND_CLASSES[background]} ${PADDING_CLASSES[paddingY]} ${ALIGN_CLASSES[align]}`}
    >
      <div className="mx-auto w-full max-w-6xl px-6">{children}</div>
    </section>
  );
}

/** True when the section background is dark, so text and buttons must invert. */
export function isDarkBackground(background: Background): boolean {
  return background === "dark" || background === "accent";
}

/**
 * Button styling that adapts to the section it sits on. A dark button on a
 * dark background would be invisible, so primary flips to white there.
 */
export function blockButtonClasses(
  background: Background,
  variant: "primary" | "secondary" = "primary"
): string {
  const base =
    "inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-sm font-medium transition-colors";
  const onDark = isDarkBackground(background);

  if (variant === "primary") {
    return `${base} ${
      onDark
        ? "bg-white text-neutral-900 hover:bg-neutral-100"
        : "bg-neutral-900 text-white hover:bg-neutral-700"
    }`;
  }

  return `${base} border ${
    onDark
      ? "border-white/40 text-white hover:bg-white/10"
      : "border-neutral-300 text-neutral-800 hover:bg-neutral-50"
  }`;
}

/**
 * Muted text that works on any background.
 *
 * Using opacity instead of a fixed grey means one class is correct on white,
 * grey, dark and accent sections - no per-background variants to maintain.
 */
export const mutedTextClass = "opacity-75";

/** Centre-align block-level children when the section is centred. */
export function centreWhen(align: Alignment): string {
  return align === "center" ? "mx-auto" : "";
}
