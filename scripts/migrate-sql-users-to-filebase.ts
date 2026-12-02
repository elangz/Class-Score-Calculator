/**
 * Moves accounts and saved courses from the old MySQL database to Filebase.
 *
 *   npm run migrate:filebase -- --dry-run   # report only, writes nothing
 *   npm run migrate:filebase                # copy for real
 *
 * Needs LEGACY_DATABASE_URL (the old MySQL), FILEBASE_ACCESS_KEY,
 * FILEBASE_SECRET_KEY, FILEBASE_BUCKET, and the same AUTH_SECRET the app
 * uses on Vercel (email lookups depend on it).
 *
 * MySQL is only read, never changed. Running it again skips accounts already
 * copied. Sessions and reset links aren't copied, so everyone signs in once.
 * Prints a JSON report and exits 1 if anything failed.
 */
import mysql from "mysql2/promise";
import { createFilebaseStore, readFilebaseConfig } from "../src/lib/storage/filebase";
import { migrateUsers, type SqlCourseRow, type SqlUserRow } from "./lib/migrate-users";

async function main() {
  const dryRun = process.argv.includes("--dry-run");
  const sqlUrl = process.env.LEGACY_DATABASE_URL;
  const secret = process.env.AUTH_SECRET;
  if (!sqlUrl) throw new Error("Set LEGACY_DATABASE_URL to the old MySQL database.");
  if (!secret || secret.length < 32) {
    throw new Error("Set AUTH_SECRET to the same value the app uses (at least 32 characters).");
  }

  const connection = await mysql.createConnection({ uri: sqlUrl, timezone: "Z" });
  let users: SqlUserRow[];
  let courses: SqlCourseRow[];
  try {
    const [userRows] = await connection.query(
      "SELECT id, email, password_hash, is_admin, created_at FROM users ORDER BY id"
    );
    const [courseRows] = await connection.query(
      "SELECT user_id, course_id, data, updated_at FROM courses"
    );
    users = userRows as SqlUserRow[];
    courses = courseRows as SqlCourseRow[];
  } finally {
    await connection.end();
  }

  const report = await migrateUsers(
    createFilebaseStore(readFilebaseConfig()),
    secret,
    users,
    courses,
    { dryRun }
  );
  console.log(JSON.stringify(report, null, 2));
  if (report.failed > 0 || report.courses.failed > 0) process.exit(1);
}

main().catch((error) => {
  console.error("Migration failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
