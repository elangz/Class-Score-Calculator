/**
 * In-memory AuthRepo for tests. Mirrors the MySQL behaviour, including
 * cascading deletes and last-write-wins course saves.
 */
import { DuplicateEmailError, type AuthRepo, type StoredCourse, type UserRecord } from "./types";

export function createMemoryRepo(): AuthRepo & { _dump(): unknown } {
  let nextId = 1;
  const users = new Map<number, UserRecord>();
  const sessions = new Map<string, { userId: number; expiresAt: Date }>();
  const resets = new Map<string, { userId: number; expiresAt: Date; usedAt: Date | null }>();
  const limits = new Map<string, { windowStart: Date; count: number }>();
  const courses = new Map<number, Map<string, StoredCourse>>();

  return {
    _dump: () => ({ users, sessions, resets, limits, courses }),

    async findUserByEmail(email) {
      return [...users.values()].find((u) => u.email === email) ?? null;
    },
    async findUserById(id) {
      return users.get(id) ?? null;
    },
    async createUser(email, passwordHash, now) {
      if ([...users.values()].some((u) => u.email === email)) throw new DuplicateEmailError();
      const id = nextId++;
      users.set(id, { id, email, passwordHash, isAdmin: false, createdAt: now, lastLoginAt: null });
      return id;
    },
    async updatePassword(userId, passwordHash) {
      const user = users.get(userId);
      if (user) user.passwordHash = passwordHash;
    },
    async setLastLogin(userId, now) {
      const user = users.get(userId);
      if (user) user.lastLoginAt = now;
    },
    async setAdmin(userId, isAdmin) {
      const user = users.get(userId);
      if (user) user.isAdmin = isAdmin;
    },
    async deleteUser(userId) {
      users.delete(userId);
      for (const [hash, s] of sessions) if (s.userId === userId) sessions.delete(hash);
      for (const [hash, r] of resets) if (r.userId === userId) resets.delete(hash);
      courses.delete(userId);
    },
    async listUsers() {
      return [...users.values()]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((u) => ({
          id: u.id,
          email: u.email,
          isAdmin: u.isAdmin,
          createdAt: u.createdAt,
          lastLoginAt: u.lastLoginAt,
          courseCount: courses.get(u.id)?.size ?? 0,
        }));
    },

    async createSession(tokenHash, userId, expiresAt) {
      sessions.set(tokenHash, { userId, expiresAt });
    },
    async findSession(tokenHash) {
      return sessions.get(tokenHash) ?? null;
    },
    async deleteSession(tokenHash) {
      sessions.delete(tokenHash);
    },
    async deleteUserSessions(userId, keepTokenHash) {
      for (const [hash, s] of sessions) {
        if (s.userId === userId && hash !== keepTokenHash) sessions.delete(hash);
      }
    },
    async deleteExpiredSessions(now) {
      for (const [hash, s] of sessions) if (s.expiresAt <= now) sessions.delete(hash);
      for (const [hash, r] of resets) if (r.expiresAt <= now) resets.delete(hash);
    },

    async createPasswordReset(tokenHash, userId, expiresAt) {
      resets.set(tokenHash, { userId, expiresAt, usedAt: null });
    },
    async consumePasswordReset(tokenHash, now) {
      const reset = resets.get(tokenHash);
      if (!reset || reset.usedAt || reset.expiresAt <= now) return null;
      reset.usedAt = now;
      return reset.userId;
    },
    async invalidatePasswordResets(userId, now) {
      for (const r of resets.values()) if (r.userId === userId && !r.usedAt) r.usedAt = now;
    },

    async getRateLimitCount(key, now, windowMs) {
      const entry = limits.get(key);
      if (!entry || entry.windowStart.getTime() + windowMs <= now.getTime()) return 0;
      return entry.count;
    },
    async incrementRateLimit(key, now, windowMs) {
      const entry = limits.get(key);
      if (!entry || entry.windowStart.getTime() + windowMs <= now.getTime()) {
        limits.set(key, { windowStart: now, count: 1 });
      } else {
        entry.count += 1;
      }
    },
    async clearRateLimit(key) {
      limits.delete(key);
    },

    async listCourses(userId) {
      return [...(courses.get(userId)?.values() ?? [])].sort(
        (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime()
      );
    },
    async countCourses(userId) {
      return courses.get(userId)?.size ?? 0;
    },
    async upsertCourse(userId, courseId, data, updatedAt) {
      const forUser = courses.get(userId) ?? new Map<string, StoredCourse>();
      courses.set(userId, forUser);
      const existing = forUser.get(courseId);
      if (existing && existing.updatedAt > updatedAt) return;
      // Round-trip through JSON like the database does.
      forUser.set(courseId, { courseId, data: JSON.parse(JSON.stringify(data)), updatedAt });
    },
    async deleteCourse(userId, courseId) {
      courses.get(userId)?.delete(courseId);
    },
  };
}
