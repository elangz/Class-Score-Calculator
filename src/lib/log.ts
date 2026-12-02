/**
 * Structured auth logs: one JSON line per event, which Vercel's log viewer
 * shows and can filter. Fields are an allow-list, so passwords, hashes,
 * tokens, keys and full email addresses can't be logged by accident.
 */
import { createHash } from "node:crypto";

export type AuthEvent =
  | "AUTH_LOGIN_SUCCESS"
  | "AUTH_LOGIN_FAILURE"
  | "AUTH_SIGNUP"
  | "AUTH_LOGOUT"
  | "PASSWORD_RESET_CREATED"
  | "PASSWORD_RESET_COMPLETED";

export interface AuthLogFields {
  userId?: string;
  /** Pass the email; only a short hash of it is logged. */
  email?: string;
  reason?: "bad_credentials" | "rate_limited" | "invalid_token" | "unknown_email";
}

/** Short, one-way tag for an email, so repeated events for one address can be grouped. */
function emailTag(email: string): string {
  return createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 12);
}

export function logAuthEvent(event: AuthEvent, fields: AuthLogFields = {}): void {
  if (process.env.NODE_ENV === "test" || process.env.VITEST) return;
  const line: Record<string, string> = { event, at: new Date().toISOString() };
  if (fields.userId) line.userId = fields.userId;
  if (fields.email) line.emailTag = emailTag(fields.email);
  if (fields.reason) line.reason = fields.reason;
  console.info(JSON.stringify(line));
}
