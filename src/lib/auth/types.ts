/**
 * Storage interface for accounts. The MySQL version is in mysql-repo.ts;
 * memory-repo.ts implements the same interface for tests.
 */

export interface UserRecord {
  id: number;
  email: string;
  passwordHash: string;
  isAdmin: boolean;
  createdAt: Date;
  lastLoginAt: Date | null;
}

/** What the rest of the app gets about the signed-in user. Never the hash. */
export interface SessionUser {
  id: number;
  email: string;
  isAdmin: boolean;
}

export interface AdminUserRow {
  id: number;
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
  findUserById(id: number): Promise<UserRecord | null>;
  /** Throws DuplicateEmailError if the email is taken. */
  createUser(email: string, passwordHash: string, now: Date): Promise<number>;
  updatePassword(userId: number, passwordHash: string): Promise<void>;
  setLastLogin(userId: number, now: Date): Promise<void>;
  setAdmin(userId: number, isAdmin: boolean): Promise<void>;
  deleteUser(userId: number): Promise<void>;
  listUsers(): Promise<AdminUserRow[]>;

  createSession(tokenHash: string, userId: number, expiresAt: Date, now: Date): Promise<void>;
  findSession(tokenHash: string): Promise<{ userId: number; expiresAt: Date } | null>;
  deleteSession(tokenHash: string): Promise<void>;
  /** Deletes every session for the user, except `keepTokenHash` if given. */
  deleteUserSessions(userId: number, keepTokenHash?: string): Promise<void>;
  deleteExpiredSessions(now: Date): Promise<void>;

  createPasswordReset(tokenHash: string, userId: number, expiresAt: Date, now: Date): Promise<void>;
  /**
   * Marks the reset used and returns its user, only if it exists, is unused
   * and hasn't expired. Must be atomic so a link can't be used twice.
   */
  consumePasswordReset(tokenHash: string, now: Date): Promise<number | null>;
  /** Cancels any other unused reset links for the user. */
  invalidatePasswordResets(userId: number, now: Date): Promise<void>;

  /** Attempts recorded in the current window (0 if the window has ended). */
  getRateLimitCount(key: string, now: Date, windowMs: number): Promise<number>;
  /** Records one attempt, starting a new window if the old one ended. */
  incrementRateLimit(key: string, now: Date, windowMs: number): Promise<void>;
  clearRateLimit(key: string): Promise<void>;

  listCourses(userId: number): Promise<StoredCourse[]>;
  countCourses(userId: number): Promise<number>;
  /** Last write wins: an older `updatedAt` than the stored one is ignored. */
  upsertCourse(userId: number, courseId: string, data: unknown, updatedAt: Date): Promise<void>;
  deleteCourse(userId: number, courseId: string): Promise<void>;
}

export interface Mailer {
  sendPasswordReset(to: string, resetUrl: string): Promise<void>;
}
