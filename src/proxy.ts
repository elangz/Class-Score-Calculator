/**
 * Sends signed-out visitors from the account and admin pages to sign-in.
 * This only checks that a session cookie exists, as a quick redirect. Every
 * page, action and API route checks the session against the database itself.
 */
import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "csc_session";

export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();

  // nextUrl's pathname excludes the base path, and clone() keeps it.
  const url = request.nextUrl.clone();
  const next = url.pathname;
  url.pathname = "/login";
  url.search = "";
  url.searchParams.set("next", next);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/account/:path*", "/admin/:path*"],
};
