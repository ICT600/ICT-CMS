import { NextResponse, type NextRequest } from "next/server";

import { SESSION_COOKIE } from "@/lib/auth/session";

/**
 * Redirects signed-out visitors to the sign-in page.
 *
 * In Next.js 16 this file is `proxy.ts` — the old `middleware` convention was
 * renamed to make the network boundary clearer.
 *
 * **This is not the security boundary.** It only checks that a session cookie
 * is present, which anyone can fake; it does not validate it. Its job is to
 * avoid rendering a whole admin page just to redirect. The real check is
 * `requireUser()` in each protected layout, which validates against the
 * database.
 *
 * Keeping it to a cookie read also keeps it fast — this runs on every matched
 * request, and a database round trip here would tax every navigation.
 */
export function proxy(request: NextRequest) {
  const hasCookie = request.cookies.has(SESSION_COOKIE);

  if (hasCookie) return NextResponse.next();

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(
    request.nextUrl.pathname + request.nextUrl.search
  )}`;

  return NextResponse.redirect(url);
}

export const config = {
  /**
   * Only the private surfaces. The public site, the sign-in and setup pages,
   * and static assets are deliberately absent.
   *
   * Note `/uploads` is NOT matched: uploaded files are served as static assets
   * and are public by design, the same as on any CMS. Do not put anything
   * confidential in the media library.
   */
  matcher: ["/admin/:path*", "/editor/:path*", "/preview/:path*"],
};
