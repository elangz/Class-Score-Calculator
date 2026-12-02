/**
 * In-memory ObjectStore with the same conditional-write rules as S3.
 * Used by tests, and by `npm run dev` when Filebase isn't configured.
 * Data is lost when the process restarts.
 */
import { PreconditionFailedError, type ObjectStore } from "./object-store";

export function createMemoryStore(): ObjectStore & { size(): number } {
  const objects = new Map<string, { body: string; etag: string }>();
  let version = 0;

  return {
    size: () => objects.size,

    async get(key) {
      const object = objects.get(key);
      return object ? { ...object } : null;
    },

    async put(key, body, options = {}) {
      const existing = objects.get(key);
      if (options.ifNoneMatch === "*" && existing) throw new PreconditionFailedError(key);
      if (options.ifMatch !== undefined && existing?.etag !== options.ifMatch) {
        throw new PreconditionFailedError(key);
      }
      version += 1;
      const etag = `"m${version}"`;
      objects.set(key, { body, etag });
      return etag;
    },

    async delete(key) {
      objects.delete(key);
    },

    async list(prefix) {
      return [...objects.keys()].filter((key) => key.startsWith(prefix));
    },
  };
}
