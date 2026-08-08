import type { ComponentProps } from "react";

/**
 * Button styling, defined once.
 *
 * Exported as class strings rather than a component so they can be applied to
 * <button>, <a> and Next's <Link> without three wrapper components.
 */

const base =
  "inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-60";

export const buttonStyles = {
  primary: `${base} bg-neutral-900 text-white hover:bg-neutral-700`,
  secondary: `${base} border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-50`,
  danger: `${base} border border-red-200 bg-white text-red-600 hover:bg-red-50`,
} as const;

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonStyles }) {
  return (
    <button {...props} className={`${buttonStyles[variant]} ${className}`} />
  );
}
