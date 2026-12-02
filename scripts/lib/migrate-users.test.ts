// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { migrateUsers, legacyUserId, type SqlCourseRow, type SqlUserRow } from "./migrate-users";
import { createMemoryStore } from "../../src/lib/storage/memory-store";
import { createFilebaseRepo } from "../../src/lib/storage/filebase-repo";
import { hashPassword } from "../../src/lib/auth/password";
import { logIn, type AuthDeps } from "../../src/lib/auth/service";

const SECRET = "migration-test-secret-0123456789";

const course = (id: string, name: string) => ({
  id,
  name,
  gradingMode: "categoryWeighted",
  targetGrade: 80,
  allowExtraCredit: false,
  // An old v1 course: the letter grade scale must be dropped on the way.
  letterGradeScale: [{ letter: "A+", minPercentage: 90, maxPercentage: 100 }],
  categories: [],
  schemaVersion: 1,
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-02-01T00:00:00.000Z",
});

describe("SQL to Filebase migration", () => {
  let users: SqlUserRow[];
  let courses: SqlCourseRow[];

  beforeEach(async () => {
    users = [
      { id: 1, email: "Ada@Example.com", password_hash: await hashPassword("ada password 1"), is_admin: 1, created_at: new Date("2026-01-01T00:00:00Z") },
      { id: 2, email: "bob@example.com", password_hash: await hashPassword("bob password 2"), is_admin: 0, created_at: new Date("2026-01-02T00:00:00Z") },
      { id: 3, email: "carl@example.com", password_hash: "bcrypt-not-supported", is_admin: 0, created_at: new Date("2026-01-03T00:00:00Z") },
    ];
    courses = [
      { user_id: 1, course_id: "c-ada-1", data: course("c-ada-1", "Calculus"), updated_at: new Date("2026-02-01T00:00:00Z") },
      // MariaDB returns JSON columns as strings.
      { user_id: 2, course_id: "c-bob-1", data: JSON.stringify(course("c-bob-1", "Physics")), updated_at: new Date("2026-02-01T00:00:00Z") },
      { user_id: 3, course_id: "c-carl-1", data: course("c-carl-1", "Art"), updated_at: new Date("2026-02-01T00:00:00Z") },
    ];
  });

  it("dry run reports without writing anything", async () => {
    const store = createMemoryStore();
    const report = await migrateUsers(store, SECRET, users, courses, { dryRun: true });
    expect(report).toMatchObject({ dryRun: true, sqlUsers: 3, uploaded: 2, skipped: 0, failed: 1 });
    expect(store.size()).toBe(0);
  });

  it("copies users and courses, and migrated users can sign in", async () => {
    const store = createMemoryStore();
    const report = await migrateUsers(store, SECRET, users, courses, { dryRun: false });
    expect(report).toMatchObject({ sqlUsers: 3, uploaded: 2, skipped: 0, failed: 1 });
    expect(report.courses).toEqual({ sql: 3, uploaded: 2, failed: 1 });
    expect(report.failures).toEqual([{ legacyId: 3, reason: "password hash isn't scrypt" }]);
    // The report never contains emails or hashes.
    expect(JSON.stringify(report)).not.toMatch(/example\.com|scrypt\$/);

    const repo = createFilebaseRepo(store, { emailHashSecret: SECRET });
    const ada = await repo.findUserByEmail("ada@example.com");
    expect(ada).toMatchObject({ id: legacyUserId(1), isAdmin: true });
    const [saved] = await repo.listCourses(legacyUserId(1));
    expect((saved.data as { name: string }).name).toBe("Calculus");
    expect(saved.data).not.toHaveProperty("letterGradeScale");

    const deps: AuthDeps = { repo, mailer: { sendPasswordReset: async () => {} } };
    expect((await logIn(deps, "Ada@example.com", "ada password 1", null)).ok).toBe(true);
    expect((await logIn(deps, "bob@example.com", "bob password 2", null)).ok).toBe(true);
  });

  it("running twice creates no duplicates", async () => {
    const store = createMemoryStore();
    await migrateUsers(store, SECRET, users, courses, { dryRun: false });
    const sizeAfterFirst = store.size();
    const second = await migrateUsers(store, SECRET, users, courses, { dryRun: false });
    expect(second).toMatchObject({ uploaded: 0, skipped: 2, failed: 1 });
    expect(store.size()).toBe(sizeAfterFirst);
    expect(await store.list("users/")).toHaveLength(2);
  });

  it("refuses to take over an email already used by a newer account", async () => {
    const store = createMemoryStore();
    const repo = createFilebaseRepo(store, { emailHashSecret: SECRET });
    const newId = await repo.createUser("bob@example.com", await hashPassword("new bob password"), new Date());
    const report = await migrateUsers(store, SECRET, users.slice(0, 2), [], { dryRun: false });
    expect(report.failures).toEqual([{ legacyId: 2, reason: "email already used by another account" }]);
    expect((await repo.findUserByEmail("bob@example.com"))?.id).toBe(newId);
  });
});
