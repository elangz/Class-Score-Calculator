/**
 * AuthRepo backed by MySQL. Every query is parameterized.
 * Written to also run on MariaDB (uses VALUES() rather than row aliases,
 * and accepts JSON columns returned as strings).
 * No "server-only" import: the CLI scripts use it too. It holds no secrets;
 * the pool it's given comes from db.ts, which is server-only.
 */
import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import {
  DuplicateEmailError,
  type AdminUserRow,
  type AuthRepo,
  type StoredCourse,
  type UserRecord,
} from "./types";

interface UserRow extends RowDataPacket {
  id: number;
  email: string;
  password_hash: string;
  is_admin: number;
  created_at: Date;
  last_login_at: Date | null;
}

function toUser(row: UserRow): UserRecord {
  return {
    id: Number(row.id),
    email: row.email,
    passwordHash: row.password_hash,
    isAdmin: Boolean(row.is_admin),
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

function parseJson(value: unknown): unknown {
  return typeof value === "string" ? JSON.parse(value) : value;
}

export function createMysqlRepo(pool: Pool): AuthRepo {
  return {
    async findUserByEmail(email) {
      const [rows] = await pool.execute<UserRow[]>("SELECT * FROM users WHERE email = ?", [email]);
      return rows[0] ? toUser(rows[0]) : null;
    },

    async findUserById(id) {
      const [rows] = await pool.execute<UserRow[]>("SELECT * FROM users WHERE id = ?", [id]);
      return rows[0] ? toUser(rows[0]) : null;
    },

    async createUser(email, passwordHash, now) {
      try {
        const [result] = await pool.execute<ResultSetHeader>(
          "INSERT INTO users (email, password_hash, is_admin, created_at) VALUES (?, ?, 0, ?)",
          [email, passwordHash, now]
        );
        return result.insertId;
      } catch (error) {
        if ((error as { code?: string }).code === "ER_DUP_ENTRY") throw new DuplicateEmailError();
        throw error;
      }
    },

    async updatePassword(userId, passwordHash) {
      await pool.execute("UPDATE users SET password_hash = ? WHERE id = ?", [passwordHash, userId]);
    },

    async setLastLogin(userId, now) {
      await pool.execute("UPDATE users SET last_login_at = ? WHERE id = ?", [now, userId]);
    },

    async setAdmin(userId, isAdmin) {
      await pool.execute("UPDATE users SET is_admin = ? WHERE id = ?", [isAdmin ? 1 : 0, userId]);
    },

    async deleteUser(userId) {
      await pool.execute("DELETE FROM users WHERE id = ?", [userId]);
    },

    async listUsers() {
      const [rows] = await pool.execute<(UserRow & { course_count: number })[]>(
        `SELECT u.id, u.email, u.is_admin, u.created_at, u.last_login_at,
                COUNT(c.course_id) AS course_count
           FROM users u
           LEFT JOIN courses c ON c.user_id = u.id
          GROUP BY u.id, u.email, u.is_admin, u.created_at, u.last_login_at
          ORDER BY u.created_at DESC`
      );
      return rows.map(
        (row): AdminUserRow => ({
          id: Number(row.id),
          email: row.email,
          isAdmin: Boolean(row.is_admin),
          createdAt: row.created_at,
          lastLoginAt: row.last_login_at,
          courseCount: Number(row.course_count),
        })
      );
    },

    async createSession(tokenHash, userId, expiresAt, now) {
      await pool.execute(
        "INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        [tokenHash, userId, expiresAt, now]
      );
    },

    async findSession(tokenHash) {
      const [rows] = await pool.execute<RowDataPacket[]>(
        "SELECT user_id, expires_at FROM sessions WHERE token_hash = ?",
        [tokenHash]
      );
      const row = rows[0];
      return row ? { userId: Number(row.user_id), expiresAt: row.expires_at as Date } : null;
    },

    async deleteSession(tokenHash) {
      await pool.execute("DELETE FROM sessions WHERE token_hash = ?", [tokenHash]);
    },

    async deleteUserSessions(userId, keepTokenHash) {
      if (keepTokenHash) {
        await pool.execute("DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?", [
          userId,
          keepTokenHash,
        ]);
      } else {
        await pool.execute("DELETE FROM sessions WHERE user_id = ?", [userId]);
      }
    },

    async deleteExpiredSessions(now) {
      await pool.execute("DELETE FROM sessions WHERE expires_at <= ?", [now]);
      await pool.execute("DELETE FROM password_resets WHERE expires_at <= ?", [now]);
    },

    async createPasswordReset(tokenHash, userId, expiresAt, now) {
      await pool.execute(
        "INSERT INTO password_resets (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)",
        [tokenHash, userId, expiresAt, now]
      );
    },

    async consumePasswordReset(tokenHash, now) {
      // The UPDATE is the atomic step: only one request can flip used_at.
      const [result] = await pool.execute<ResultSetHeader>(
        `UPDATE password_resets SET used_at = ?
          WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?`,
        [now, tokenHash, now]
      );
      if (result.affectedRows !== 1) return null;
      const [rows] = await pool.execute<RowDataPacket[]>(
        "SELECT user_id FROM password_resets WHERE token_hash = ?",
        [tokenHash]
      );
      return rows[0] ? Number(rows[0].user_id) : null;
    },

    async invalidatePasswordResets(userId, now) {
      await pool.execute(
        "UPDATE password_resets SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
        [now, userId]
      );
    },

    async getRateLimitCount(key, now, windowMs) {
      const [rows] = await pool.execute<RowDataPacket[]>(
        "SELECT count, window_start FROM rate_limits WHERE `key` = ?",
        [key]
      );
      const row = rows[0];
      if (!row) return 0;
      const windowStart = row.window_start as Date;
      return windowStart.getTime() + windowMs <= now.getTime() ? 0 : Number(row.count);
    },

    async incrementRateLimit(key, now, windowMs) {
      const cutoff = new Date(now.getTime() - windowMs);
      // `count` is assigned before `window_start`, so its IF still sees the old window.
      await pool.execute(
        `INSERT INTO rate_limits (\`key\`, window_start, count) VALUES (?, ?, 1)
         ON DUPLICATE KEY UPDATE
           count = IF(window_start <= ?, 1, count + 1),
           window_start = IF(window_start <= ?, ?, window_start)`,
        [key, now, cutoff, cutoff, now]
      );
    },

    async clearRateLimit(key) {
      await pool.execute("DELETE FROM rate_limits WHERE `key` = ?", [key]);
    },

    async listCourses(userId) {
      const [rows] = await pool.execute<RowDataPacket[]>(
        "SELECT course_id, data, updated_at FROM courses WHERE user_id = ? ORDER BY updated_at DESC",
        [userId]
      );
      return rows.map(
        (row): StoredCourse => ({
          courseId: row.course_id as string,
          data: parseJson(row.data),
          updatedAt: row.updated_at as Date,
        })
      );
    },

    async countCourses(userId) {
      const [rows] = await pool.execute<RowDataPacket[]>(
        "SELECT COUNT(*) AS n FROM courses WHERE user_id = ?",
        [userId]
      );
      return Number(rows[0]?.n ?? 0);
    },

    async upsertCourse(userId, courseId, data, updatedAt) {
      // Keep whichever copy is newer. `data` is assigned before `updated_at`
      // so its IF compares against the stored time.
      await pool.execute(
        `INSERT INTO courses (user_id, course_id, data, updated_at) VALUES (?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           data = IF(VALUES(updated_at) >= updated_at, VALUES(data), data),
           updated_at = GREATEST(updated_at, VALUES(updated_at))`,
        [userId, courseId, JSON.stringify(data), updatedAt]
      );
    },

    async deleteCourse(userId, courseId) {
      await pool.execute("DELETE FROM courses WHERE user_id = ? AND course_id = ?", [
        userId,
        courseId,
      ]);
    },
  };
}
