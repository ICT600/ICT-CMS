import type { IconName } from "@/components/ui/icon";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
};

/**
 * The admin navigation, defined once and used by both the desktop sidebar and
 * the mobile nav strip. Adding a section here adds it to both.
 */
export const ADMIN_NAV: NavItem[] = [
  { href: "/admin", label: "Dashboard", icon: "dashboard" },
  { href: "/admin/pages", label: "Pages", icon: "pages" },
  { href: "/admin/media", label: "Media", icon: "media" },
  { href: "/admin/ai", label: "AI", icon: "ai" },
  { href: "/admin/users", label: "Users", icon: "users" },
  { href: "/admin/settings", label: "Settings", icon: "settings" },
];

/**
 * Is `href` the section the user is currently in?
 *
 * "/admin" must match exactly, otherwise it would light up on every page
 * because every admin URL starts with it.
 */
export function isActiveNav(href: string, pathname: string): boolean {
  if (href === "/admin") return pathname === "/admin";
  return pathname === href || pathname.startsWith(`${href}/`);
}
