/**
 * Gives an existing account admin rights. There is deliberately no way to do
 * this from the website.
 *
 *   npm run make-admin -- you@example.com
 *
 * The account must already exist: sign up on the site first.
 */
import mysql from "mysql2/promise";
import { createMysqlRepo } from "../src/lib/auth/mysql-repo";
import { grantAdmin } from "../src/lib/auth/service";

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("Usage: npm run make-admin -- you@example.com");
    process.exit(1);
  }
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL is not set. Add it to .env.local or the environment.");
    process.exit(1);
  }

  const pool = mysql.createPool({ uri: url, timezone: "Z", connectionLimit: 1 });
  try {
    const result = await grantAdmin(
      {
        repo: createMysqlRepo(pool),
        mailer: { sendPasswordReset: async () => {} },
      },
      email
    );
    if (!result.ok) {
      console.error(result.error);
      process.exit(1);
    }
    console.log(`${result.value} is now an admin. They need to sign in again to see the Admin page.`);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error("Failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
