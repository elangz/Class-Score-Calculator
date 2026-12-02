/**
 * Server-side entry point for auth: wires the account logic to storage, email
 * and the session cookie. Import this only from Server Components, Server
 * Actions and Route Handlers.
 */
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { mailer } from "@/lib/email";
import { createAppRepo } from "@/lib/storage";
import { getUserForSession, type AuthDeps, type NewSession } from "./service";
import type { SessionUser } from "./types";

export const SESSION_COOKIE = "csc_session";

/**
 * Base path the app is served under, e.g. "/~tzha/class-score-calculator".
 * Fixed at build time (next.config.ts inlines it), so the cookie path always
 * matches the routes the build was made for.
 */
export const BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

let deps: AuthDeps | null = null;
export function getAuthDeps(): AuthDeps {
  deps ??= { repo: createAppRepo(), mailer };
  return deps;
}

// ============================================================================
// SESSION COOKIE
// ============================================================================

export async function setSessionCookie(session: NewSession): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, session.token, {
    httpOnly: true,
    // Browsers allow Secure cookies on http://localhost, so dev still works.
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: BASE_PATH || "/",
    expires: session.expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: BASE_PATH || "/",
    maxAge: 0,
  });
}

export async function getSessionToken(): Promise<string | undefined> {
  return (await cookies()).get(SESSION_COOKIE)?.value;
}

// ============================================================================
// DATA ACCESS LAYER
// ============================================================================

/**
 * The signed-in user, or null. Looked up once per request.
 *
 * Reads the cookie before touching storage. That marks the route as
 * per-request, so Next.js never runs it while building, and visitors with no
 * session cookie are answered without a storage lookup.
 */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = await getSessionToken();
  if (!token) return null;
  // Checking the session needs the current time. connection() tells Next.js
  // this part runs per request, so it isn't evaluated while prerendering.
  await connection();
  return getUserForSession(getAuthDeps(), token);
});

/** For pages and actions that need a signed-in user. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For admin pages and actions. Non-admins get sent home. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (!user.isAdmin) redirect("/");
  return user;
}

// ============================================================================
// REQUEST DETAILS
// ============================================================================

/**
 * The client's IP for rate limiting. Behind Apache, X-Forwarded-For ends with
 * the address Apache saw, so the last entry is the one to trust. Earlier
 * entries can be made up by the client. Only read it when TRUST_PROXY=true;
 * otherwise anyone could pick their own IP.
 */
export async function getClientIp(): Promise<string | null> {
  if (process.env.TRUST_PROXY !== "true") return null;
  const forwarded = (await headers()).get("x-forwarded-for");
  if (!forwarded) return null;
  const last = forwarded.split(",").map((part) => part.trim()).filter(Boolean).pop();
  return last ?? null;
}

/**
 * Full link for a reset email. Built from APP_URL, never from the request's
 * Host header, which an attacker could set to send victims to their own site.
 */
export function buildResetUrl(token: string): string {
  const appUrl = process.env.APP_URL;
  if (!appUrl) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Set APP_URL (e.g. https://csclub.uwaterloo.ca/~tzha/class-score-calculator).");
    }
    return `http://localhost:3000${BASE_PATH}/reset-password?token=${encodeURIComponent(token)}`;
  }
  return `${appUrl.replace(/\/+$/, "")}/reset-password?token=${encodeURIComponent(token)}`;
}
