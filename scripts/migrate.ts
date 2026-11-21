/**
 * Creates the database tables from db/schema.sql. Safe to run more than once.
 *
 *   npm run db:migrate
 *
 * Reads DATABASE_URL from the environment or .env.local.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import mysql from "mysql2/promise";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. Add it to .env.local or the environment.");
    process.exit(1);
  }

  const schema = await readFile(path.join(process.cwd(), "db", "schema.sql"), "utf8");
  const statements = schema
    .split("\n")
    .filter((line) => !line.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*$/m)
    .map((s) => s.trim())
    .filter(Boolean);

  const connection = await mysql.createConnection({ uri: url, multipleStatements: false });
  try {
    for (const statement of statements) {
      const table = statement.match(/CREATE TABLE IF NOT EXISTS\s+`?(\w+)`?/i)?.[1];
      await connection.query(statement);
      console.log(`ok  ${table ?? statement.slice(0, 60)}`);
    }
    console.log(`Done: ${statements.length} statements applied.`);
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error("Migration failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
