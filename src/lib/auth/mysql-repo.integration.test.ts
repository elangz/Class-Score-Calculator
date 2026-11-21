// @vitest-environment node
/**
 * Runs the account logic against a real MySQL database.
 * Skipped unless TEST_DATABASE_URL is set, e.g.:
 *
 *   TEST_DATABASE_URL=mysql://user:pass@localhost:3306/class_score_calculator_test npm test
 *
 * Use a throwaway database: every table is emptied before each test.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import { readFile } from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";
import { createMysqlRepo } from "./mysql-repo";
import {
  changePassword,
  deleteUserAsAdmin,
  getUserForSession,
  grantAdmin,
  logIn,
  requestPasswordReset,
  resetPassword,
  signUp,
  RATE_LIMIT_WINDOW_MS,
  type AuthDeps,
} from "./service";

const url = process.env.TEST_DATABASE_URL;
const PASSWORD = "correct horse battery";

describe.skipIf(!url)("MySQL repo", () => {
  let pool: mysql.Pool;
  let deps: AuthDeps;
  let now: Date;
  const sent: string[] = [];

  beforeAll(async () => {
    if (!/_test\b|test$/.test(new URL(url!).pathname)) {
      throw new Error("TEST_DATABASE_URL must point at a database whose name ends in _test.");
    }
    pool = mysql.createPool({ uri: url!, timezone: "Z", connectionLimit: 2 });
    const schema = await readFile(path.join(process.cwd(), "db", "schema.sql"), "utf8");
    for (const statement of schema
      .split("\n")
      .filter((l) => !l.trim().startsWith("--"))
      .join("\n")
      .split(/;\s*$/m)
      .map((s) => s.trim())
      .filter(Boolean)) {
      await pool.query(statement);
    }
  });

  afterAll(async () => {
    await pool?.end();
  });

  beforeEach(async () => {
    for (const table of ["rate_limits", "courses", "password_resets", "sessions", "users"]) {
      await pool.query(`DELETE FROM ${table}`);
    }
    sent.length = 0;
    now = new Date("2026-11-15T12:00:00.000Z");
    deps = {
      repo: createMysqlRepo(pool),
      mailer: { sendPasswordReset: async (_to, link) => void sent.push(link) },
      now: () => now,
    };
  });

  it("signs up, rejects duplicates, and finds the session", async () => {
    const result = await signUp(deps, "Student@Example.com", PASSWORD);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(await getUserForSession(deps, result.value.token)).toEqual(result.value.user);
    expect((await signUp(deps, "student@example.com", PASSWORD)).ok).toBe(false);
  });

  it("rate limits in fixed windows", async () => {
    await signUp(deps, "student@example.com", PASSWORD);
    for (let i = 0; i < 5; i++) await logIn(deps, "student@example.com", "wrong password!!", "203.0.113.1");
    expect((await logIn(deps, "student@example.com", PASSWORD, "203.0.113.1")).ok).toBe(false);
    now = new Date(now.getTime() + RATE_LIMIT_WINDOW_MS);
    expect((await logIn(deps, "student@example.com", PASSWORD, "203.0.113.1")).ok).toBe(true);
  });

  it("uses a reset link once, and ends every session", async () => {
    const signed = await signUp(deps, "student@example.com", PASSWORD);
    if (!signed.ok) throw new Error(signed.error);
    await requestPasswordReset(deps, "student@example.com", null, (t) => `https://x.test/r?token=${t}`);
    const token = new URL(sent[0]).searchParams.get("token")!;

    expect((await resetPassword(deps, token, "brand new password")).ok).toBe(true);
    expect((await resetPassword(deps, token, "another new password")).ok).toBe(false);
    expect(await getUserForSession(deps, signed.value.token)).toBeNull();
    expect((await logIn(deps, "student@example.com", "brand new password", null)).ok).toBe(true);
  });

  it("changes the password and keeps only the current session", async () => {
    const a = await signUp(deps, "student@example.com", PASSWORD);
    const b = await logIn(deps, "student@example.com", PASSWORD, null);
    if (!a.ok || !b.ok) throw new Error("setup failed");
    expect((await changePassword(deps, a.value.user.id, a.value.token, PASSWORD, "brand new password")).ok).toBe(true);
    expect(await getUserForSession(deps, a.value.token)).not.toBeNull();
    expect(await getUserForSession(deps, b.value.token)).toBeNull();
  });

  it("saves courses with last write wins and round-trips the JSON", async () => {
    const signed = await signUp(deps, "student@example.com", PASSWORD);
    if (!signed.ok) throw new Error(signed.error);
    const id = signed.value.user.id;
    const course = { id: "c1", name: "Calculus", categories: [{ name: "Quizzes", weight: 20 }] };

    await deps.repo.upsertCourse(id, "c1", course, new Date("2026-11-15T12:00:05.000Z"));
    await deps.repo.upsertCourse(id, "c1", { ...course, name: "Stale" }, new Date("2026-11-15T12:00:01.000Z"));
    let [saved] = await deps.repo.listCourses(id);
    expect(saved.data).toEqual(course);

    await deps.repo.upsertCourse(id, "c1", { ...course, name: "Newer" }, new Date("2026-11-15T12:00:09.000Z"));
    [saved] = await deps.repo.listCourses(id);
    expect((saved.data as { name: string }).name).toBe("Newer");
    expect(saved.updatedAt.toISOString()).toBe("2026-11-15T12:00:09.000Z");

    await deps.repo.deleteCourse(id, "c1");
    expect(await deps.repo.listCourses(id)).toEqual([]);
  });

  it("lists users with course counts, and admin delete cascades", async () => {
    const admin = await signUp(deps, "admin@example.com", PASSWORD);
    now = new Date(now.getTime() + 1000);
    const student = await signUp(deps, "student@example.com", PASSWORD);
    if (!admin.ok || !student.ok) throw new Error("setup failed");
    await deps.repo.upsertCourse(student.value.user.id, "c1", { name: "A" }, now);
    await deps.repo.upsertCourse(student.value.user.id, "c2", { name: "B" }, now);

    const rows = await deps.repo.listUsers();
    expect(rows.map((r) => [r.email, r.courseCount])).toEqual([
      ["student@example.com", 2],
      ["admin@example.com", 0],
    ]);

    expect((await grantAdmin(deps, "admin@example.com")).ok).toBe(true);
    const adminUser = (await getUserForSession(deps, admin.value.token))!;
    expect((await deleteUserAsAdmin(deps, adminUser, student.value.user.id)).ok).toBe(true);

    const [[counts]] = await pool.query<mysql.RowDataPacket[]>(
      `SELECT (SELECT COUNT(*) FROM courses) AS courses,
              (SELECT COUNT(*) FROM sessions WHERE user_id = ?) AS sessions`,
      [student.value.user.id]
    );
    expect(Number(counts.courses)).toBe(0);
    expect(Number(counts.sessions)).toBe(0);
  });
});
