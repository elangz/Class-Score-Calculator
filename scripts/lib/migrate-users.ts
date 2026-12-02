/**
 * Copies accounts and courses from the old MySQL rows into object storage.
 * Pure logic: it takes plain rows and an ObjectStore, so tests can run it
 * without MySQL or Filebase. The CLI wrapper is migrate-sql-users-to-filebase.ts.
 *
 * Safe to run more than once. Each MySQL user gets the fixed id
 * "usr_legacy_{id}", and a user that already exists is skipped, not copied
 * again. Courses only replace an existing copy if theirs is newer.
 */
import type { ObjectStore } from "../../src/lib/storage/object-store";
import { createFilebaseRepo } from "../../src/lib/storage/filebase-repo";
import { DuplicateEmailError } from "../../src/lib/auth/types";
import { normalizeEmail } from "../../src/lib/auth/tokens";
import { parseSavedCourse } from "../../src/lib/import";
import { migrateCourse } from "../../src/lib/persistence";
import type { Course } from "../../src/types/course";

export interface SqlUserRow {
  id: number;
  email: string;
  password_hash: string;
  is_admin: number | boolean;
  created_at: Date;
}

export interface SqlCourseRow {
  user_id: number;
  course_id: string;
  /** JSON column: an object, or a string on MariaDB. */
  data: unknown;
  updated_at: Date;
}

export interface MigrationReport {
  dryRun: boolean;
  sqlUsers: number;
  uploaded: number;
  skipped: number;
  failed: number;
  courses: { sql: number; uploaded: number; failed: number };
  /** Ids and reasons only; never emails or password hashes. */
  failures: { legacyId: number; reason: string }[];
}

export const legacyUserId = (id: number) => `usr_legacy_${id}`;

export async function migrateUsers(
  store: ObjectStore,
  emailHashSecret: string,
  users: SqlUserRow[],
  courses: SqlCourseRow[],
  { dryRun }: { dryRun: boolean }
): Promise<MigrationReport> {
  const repo = createFilebaseRepo(store, { emailHashSecret });
  const report: MigrationReport = {
    dryRun,
    sqlUsers: users.length,
    uploaded: 0,
    skipped: 0,
    failed: 0,
    courses: { sql: courses.length, uploaded: 0, failed: 0 },
    failures: [],
  };
  const migratedIds = new Set<number>();

  for (const row of users) {
    const id = legacyUserId(row.id);
    const email = normalizeEmail(row.email);
    try {
      if (!row.password_hash.startsWith("scrypt$")) throw new Error("password hash isn't scrypt");

      if (dryRun) {
        const existing = await repo.findUserById(id);
        if (existing) report.skipped += 1;
        else if (await repo.findUserByEmail(email)) throw new DuplicateEmailError();
        else report.uploaded += 1;
        migratedIds.add(row.id);
        continue;
      }

      const result = await repo.createUserWithId(
        id,
        email,
        row.password_hash,
        new Date(row.created_at),
        Boolean(row.is_admin)
      );

      // Verify by reading back the way sign-in does: email index, then user.
      const check = await repo.findUserByEmail(email);
      if (!check || check.id !== id || check.passwordHash !== row.password_hash) {
        throw new Error("read-back check failed");
      }
      if (result === "created") report.uploaded += 1;
      else report.skipped += 1;
      migratedIds.add(row.id);
    } catch (error) {
      report.failed += 1;
      report.failures.push({
        legacyId: row.id,
        reason: error instanceof DuplicateEmailError
          ? "email already used by another account"
          : error instanceof Error ? error.message : "unknown error",
      });
    }
  }

  for (const row of courses) {
    // Only move courses whose owner moved.
    if (!migratedIds.has(row.user_id)) {
      report.courses.failed += 1;
      continue;
    }
    try {
      const raw = typeof row.data === "string" ? JSON.parse(row.data) : row.data;
      const parsed = parseSavedCourse(migrateCourse(raw as Course));
      if (!parsed.success) throw new Error(parsed.error);
      if (!dryRun) {
        await repo.upsertCourse(
          legacyUserId(row.user_id),
          row.course_id,
          parsed.course,
          new Date(row.updated_at)
        );
      }
      report.courses.uploaded += 1;
    } catch {
      report.courses.failed += 1;
    }
  }

  return report;
}
