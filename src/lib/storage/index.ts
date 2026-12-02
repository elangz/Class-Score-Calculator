/**
 * The app's storage: Filebase when it's configured, otherwise an in-memory
 * store for local development. Production refuses to run without Filebase.
 */
import "server-only";
import { createFilebaseStore, isFilebaseConfigured } from "./filebase";
import { createMemoryStore } from "./memory-store";
import { createFilebaseRepo } from "./filebase-repo";
import { StorageError, type ObjectStore } from "./object-store";

declare global {
  // One in-memory store across dev hot reloads, so accounts survive edits.
  var __cscDevStore: ObjectStore | undefined;
}

function getStore(): ObjectStore {
  if (isFilebaseConfigured()) return createFilebaseStore();
  // Escape hatch for testing a production build locally without a bucket.
  // Never set this on Vercel: every account would vanish on each cold start.
  const allowMemory = process.env.UNSAFE_IN_MEMORY_STORAGE === "true";
  if (process.env.NODE_ENV === "production" && !allowMemory) {
    throw new StorageError(
      "Set FILEBASE_ACCESS_KEY, FILEBASE_SECRET_KEY and FILEBASE_BUCKET to store accounts."
    );
  }
  if (!globalThis.__cscDevStore) {
    console.warn(
      "[dev] Filebase isn't configured, so accounts are kept in memory and lost when the server restarts."
    );
    globalThis.__cscDevStore = createMemoryStore();
  }
  return globalThis.__cscDevStore;
}

function getEmailHashSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new StorageError("Set AUTH_SECRET (at least 32 random characters).");
  }
  return "dev-only-email-hash-secret-not-for-production";
}

export function createAppRepo() {
  return createFilebaseRepo(getStore(), { emailHashSecret: getEmailHashSecret() });
}
