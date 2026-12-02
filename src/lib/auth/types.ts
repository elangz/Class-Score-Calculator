/**
 * Storage interface for accounts. The Filebase version is in
 * src/lib/storage/filebase-repo.ts; tests run it on an in-memory store.
 */

export interface UserRecord {
  /** Opaque id, e.g. "usr_…" (or "usr_legacy_…" for accounts moved from MySQL). */
  id: string;
  email: string;
  passwordHash: string;
  isAdmin: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
}

/** What the rest of the app gets about the signed-in user. Never the hash. */
export interface SessionUser {
  id: string;
  email: string;
  isAdmin: boolean;
}

export interface AdminUserRow {
  id: string;
  email: string;
  isAdmin: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
  courseCount: number;
}

export interface StoredCourse {
  courseId: string;
  data: unknown;
  updatedAt: Date;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super("An account with that email already exists.");
  }
}

export interface AuthRepo {
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  /** Throws DuplicateEmailError if the email is taken. */
  createUser(email: string, passwordHash: string, now: Date): Promise<string>;
  updatePassword(userId: string, passwordHash: string): Promise<void>;
  setLastLogin(userId: string, now: Date): Promise<void>;
  setAdmin(userId: string, isAdmin: boolean): Promise<void>;
  deleteUser(userId: string): Promise<void>;
  listUsers(): Promise<AdminUserRow[]>;

  createSession(tokenHash: string, userId: string, expiresAt: Date, now: Date): Promise<void>;
  /**
   * The session's user, only if the session exists, hasn't expired, and
   * hasn't been ended by a password change or "sign out other devices".
   */
  findSession(tokenHash: string, now: Date): Promise<{ userId: string; expiresAt: Date } | null>;
  deleteSession(tokenHash: string): Promise<void>;
  /** Ends every session for the user, except `keepTokenHash` if given. */
  deleteUserSessions(userId: string, keepTokenHash?: string): Promise<void>;
  deleteExpiredSessions(now: Date): Promise<number>;

  createPasswordReset(tokenHash: string, userId: string, expiresAt: Date, now: Date): Promise<void>;
  /**
   * Marks the reset used and returns its user, only if it exists, is unused
   * and hasn't expired. Must be atomic so a link can't be used twice.
   */
  consumePasswordReset(tokenHash: string, now: Date): Promise<string | null>;
  /** Cancels any other unused reset links for the user. */
  invalidatePasswordResets(userId: string, now: Date): Promise<void>;

  /** Attempts recorded in the current window (0 if the window has ended). */
  getRateLimitCount(key: string, now: Date, windowMs: number): Promise<number>;
  /** Records one attempt, starting a new window if the old one ended. */
  incrementRateLimit(key: string, now: Date, windowMs: number): Promise<void>;
  clearRateLimit(key: string): Promise<void>;

  listCourses(userId: string): Promise<StoredCourse[]>;
  countCourses(userId: string): Promise<number>;
  /** Last write wins: an older `updatedAt` than the stored one is ignored. */
  upsertCourse(userId: string, courseId: string, data: unknown, updatedAt: Date): Promise<void>;
  deleteCourse(userId: string, courseId: string): Promise<void>;
}

export interface Mailer {
  sendPasswordReset(to: string, resetUrl: string): Promise<void>;
}
