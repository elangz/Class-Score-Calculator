/**
 * Gives an existing account admin rights. There is deliberately no way to do
 * this from the website.
 *
 *   npm run make-admin -- you@example.com
 *
 * The account must already exist: sign up on the site first. Needs the same
 * FILEBASE_* settings and AUTH_SECRET as the app.
 */
import { createFilebaseStore, readFilebaseConfig } from "../src/lib/storage/filebase";
import { createFilebaseRepo } from "../src/lib/storage/filebase-repo";
import { grantAdmin } from "../src/lib/auth/service";

async function main() {
  const email = process.argv[2];
  if (!email) {
    console.error("Usage: npm run make-admin -- you@example.com");
    process.exit(1);
  }
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    console.error("AUTH_SECRET is not set. Use the same value as the app.");
    process.exit(1);
  }

  const repo = createFilebaseRepo(createFilebaseStore(readFilebaseConfig()), {
    emailHashSecret: secret,
  });
  const result = await grantAdmin({ repo, mailer: { sendPasswordReset: async () => {} } }, email);
  if (!result.ok) {
    console.error(result.error);
    process.exit(1);
  }
  console.log(`${result.value} is now an admin. They need to sign in again to see the Admin page.`);
}

main().catch((error) => {
  console.error("Failed:", error instanceof Error ? error.message : error);
  process.exit(1);
});
