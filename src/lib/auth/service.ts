/**
 * Account logic: sign-up, login, sessions, password change and reset,
 * rate limits and admin actions. It only touches storage through AuthRepo,
 * so tests can run it against an in-memory repo.
 */
import {
  getDummyHash,
  hashPassword,
  validatePassword,
  verifyPassword,
} from "./password";
import { generateToken, hashToken, isValidEmail, normalizeEmail } from "./tokens";
import { DuplicateEmailError, type AuthRepo, type Mailer, type SessionUser } from "./types";
import { logAuthEvent } from "@/lib/log";

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const RESET_TTL_MS = 60 * 60 * 1000; // 1 hour
export const RATE_LIMIT_MAX = 5;
export const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes

export interface AuthDeps {
  repo: AuthRepo;
  mailer: Mailer;
  now?: () => Date;
}

export type Result<T = void> = { ok: true; value: T } | { ok: false; error: string };

const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = (error: string): Result<never> => ({ ok: false, error });

export interface NewSession {
  token: string;
  expiresAt: Date;
  user: SessionUser;
}

const TOO_MANY = "Too many attempts. Please wait 15 minutes and try again.";
const BAD_LOGIN = "Incorrect email or password.";

function clock(deps: AuthDeps): Date {
  return deps.now ? deps.now() : new Date();
}

async function startSession(deps: AuthDeps, user: SessionUser): Promise<NewSession> {
  const now = clock(deps);
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  await deps.repo.createSession(hashToken(token), user.id, expiresAt, now);
  return { token, expiresAt, user };
}

/** True if either key has used up its attempts in the current window. */
async function isLimited(deps: AuthDeps, keys: string[]): Promise<boolean> {
  const now = clock(deps);
  for (const key of keys) {
    if ((await deps.repo.getRateLimitCount(key, now, RATE_LIMIT_WINDOW_MS)) >= RATE_LIMIT_MAX) {
      return true;
    }
  }
  return false;
}

async function recordAttempt(deps: AuthDeps, keys: string[]): Promise<void> {
  const now = clock(deps);
  for (const key of keys) {
    await deps.repo.incrementRateLimit(key, now, RATE_LIMIT_WINDOW_MS);
  }
}

function limitKeys(kind: "login" | "reset", email: string, ip: string | null): string[] {
  const keys = [`${kind}:email:${email}`];
  if (ip) keys.push(`${kind}:ip:${ip}`);
  return keys;
}

// ============================================================================
// SIGN-UP AND LOGIN
// ============================================================================

export async function signUp(
  deps: AuthDeps,
  rawEmail: string,
  password: string
): Promise<Result<NewSession>> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) return fail("Enter a valid email address.");
  const passwordError = validatePassword(password);
  if (passwordError) return fail(passwordError);

  const now = clock(deps);
  let userId: string;
  try {
    userId = await deps.repo.createUser(email, await hashPassword(password), now);
  } catch (error) {
    if (error instanceof DuplicateEmailError) {
      return fail("An account with that email already exists. Try signing in instead.");
    }
    throw error;
  }
  await deps.repo.setLastLogin(userId, now);
  logAuthEvent("AUTH_SIGNUP", { userId });
  return ok(await startSession(deps, { id: userId, email, isAdmin: false }));
}

export async function logIn(
  deps: AuthDeps,
  rawEmail: string,
  password: string,
  ip: string | null
): Promise<Result<NewSession>> {
  const email = normalizeEmail(rawEmail);
  const keys = limitKeys("login", email, ip);
  if (await isLimited(deps, keys)) {
    logAuthEvent("AUTH_LOGIN_FAILURE", { email, reason: "rate_limited" });
    return fail(TOO_MANY);
  }

  const user = isValidEmail(email) ? await deps.repo.findUserByEmail(email) : null;
  // Always run a hash check so unknown emails take as long as real ones.
  const matches = await verifyPassword(password, user?.passwordHash ?? (await getDummyHash()));

  if (!user || !matches) {
    await recordAttempt(deps, keys);
    logAuthEvent("AUTH_LOGIN_FAILURE", { email, reason: "bad_credentials" });
    return fail(BAD_LOGIN);
  }

  // A successful login resets the per-email counter, not the per-IP one.
  await deps.repo.clearRateLimit(keys[0]);
  await deps.repo.setLastLogin(user.id, clock(deps));
  logAuthEvent("AUTH_LOGIN_SUCCESS", { userId: user.id });
  return ok(await startSession(deps, { id: user.id, email: user.email, isAdmin: user.isAdmin }));
}

export async function logOut(deps: AuthDeps, token: string): Promise<void> {
  const tokenHash = hashToken(token);
  const session = await deps.repo.findSession(tokenHash, clock(deps));
  await deps.repo.deleteSession(tokenHash);
  logAuthEvent("AUTH_LOGOUT", { userId: session?.userId });
}

/** The signed-in user for a session cookie, or null if it's missing or expired. */
export async function getUserForSession(
  deps: AuthDeps,
  token: string | undefined
): Promise<SessionUser | null> {
  if (!token) return null;
  const tokenHash = hashToken(token);
  const session = await deps.repo.findSession(tokenHash, clock(deps));
  if (!session) return null;
  if (session.expiresAt.getTime() <= clock(deps).getTime()) {
    await deps.repo.deleteSession(tokenHash);
    return null;
  }
  const user = await deps.repo.findUserById(session.userId);
  if (!user) return null;
  return { id: user.id, email: user.email, isAdmin: user.isAdmin };
}

// ============================================================================
// PASSWORD CHANGE AND RESET
// ============================================================================

/** Requires the current password. Signs out every other session. */
export async function changePassword(
  deps: AuthDeps,
  userId: string,
  currentToken: string,
  currentPassword: string,
  newPassword: string
): Promise<Result> {
  const user = await deps.repo.findUserById(userId);
  if (!user) return fail("Your account no longer exists.");
  if (!(await verifyPassword(currentPassword, user.passwordHash))) {
    return fail("Your current password is incorrect.");
  }
  const passwordError = validatePassword(newPassword);
  if (passwordError) return fail(passwordError);
  if (currentPassword === newPassword) {
    return fail("Your new password must be different from your current one.");
  }

  await deps.repo.updatePassword(userId, await hashPassword(newPassword));
  await deps.repo.deleteUserSessions(userId, hashToken(currentToken));
  await deps.repo.invalidatePasswordResets(userId, clock(deps));
  return ok(undefined);
}

export async function signOutOtherSessions(
  deps: AuthDeps,
  userId: string,
  currentToken: string
): Promise<void> {
  await deps.repo.deleteUserSessions(userId, hashToken(currentToken));
}

/**
 * Emails a reset link if the address has an account. Callers must show the
 * same message whatever happens, so nobody can tell which emails have accounts.
 * `buildResetUrl` turns the raw token into the full link.
 */
export async function requestPasswordReset(
  deps: AuthDeps,
  rawEmail: string,
  ip: string | null,
  buildResetUrl: (token: string) => string
): Promise<void> {
  const email = normalizeEmail(rawEmail);
  if (!isValidEmail(email)) return;

  const keys = limitKeys("reset", email, ip);
  if (await isLimited(deps, keys)) return;
  await recordAttempt(deps, keys);

  const user = await deps.repo.findUserByEmail(email);
  if (!user) return;

  const now = clock(deps);
  const token = generateToken();
  await deps.repo.createPasswordReset(
    hashToken(token),
    user.id,
    new Date(now.getTime() + RESET_TTL_MS),
    now
  );
  logAuthEvent("PASSWORD_RESET_CREATED", { userId: user.id });
  await deps.mailer.sendPasswordReset(user.email, buildResetUrl(token));
}

/** Uses a reset link once. Signs out every session, including old devices. */
export async function resetPassword(
  deps: AuthDeps,
  token: string,
  newPassword: string
): Promise<Result> {
  const passwordError = validatePassword(newPassword);
  if (passwordError) return fail(passwordError);

  const now = clock(deps);
  const userId = await deps.repo.consumePasswordReset(hashToken(token), now);
  if (userId === null) {
    return fail("This reset link is invalid or has expired. Request a new one.");
  }

  await deps.repo.updatePassword(userId, await hashPassword(newPassword));
  await deps.repo.deleteUserSessions(userId);
  await deps.repo.invalidatePasswordResets(userId, now);
  logAuthEvent("PASSWORD_RESET_COMPLETED", { userId });
  return ok(undefined);
}

// ============================================================================
// ADMIN
// ============================================================================

export async function deleteUserAsAdmin(
  deps: AuthDeps,
  admin: SessionUser,
  targetUserId: string
): Promise<Result> {
  if (!admin.isAdmin) return fail("Only admins can delete accounts.");
  if (admin.id === targetUserId) return fail("You can't delete your own account here.");
  const target = await deps.repo.findUserById(targetUserId);
  if (!target) return fail("That account no longer exists.");
  // Sessions, reset links and courses go with it (ON DELETE CASCADE).
  await deps.repo.deleteUser(targetUserId);
  return ok(undefined);
}

/** Used by the make-admin script. */
export async function grantAdmin(deps: AuthDeps, rawEmail: string): Promise<Result<string>> {
  const email = normalizeEmail(rawEmail);
  const user = await deps.repo.findUserByEmail(email);
  if (!user) return fail(`No account with the email ${email}. Sign up on the site first.`);
  await deps.repo.setAdmin(user.id, true);
  return ok(email);
}
