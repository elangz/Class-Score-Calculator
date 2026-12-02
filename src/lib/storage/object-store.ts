/**
 * The small slice of object storage the app needs. Implemented by Filebase
 * (filebase.ts) and an in-memory store for tests and local dev
 * (memory-store.ts).
 *
 * Conditional writes are what keep the data consistent without a database:
 * `ifNoneMatch: "*"` creates an object only if it doesn't exist yet, and
 * `ifMatch: etag` replaces it only if nobody changed it since it was read.
 */

export interface StoredObject {
  body: string;
  etag: string;
}

export interface PutOptions {
  /** "*": fail if the object already exists. */
  ifNoneMatch?: "*";
  /** Fail unless the object's current ETag is this one. */
  ifMatch?: string;
}

export interface ObjectStore {
  /** The object, or null if it doesn't exist. */
  get(key: string): Promise<StoredObject | null>;
  /** Writes the object and returns its new ETag. Throws PreconditionFailedError if a condition fails. */
  put(key: string, body: string, options?: PutOptions): Promise<string>;
  /** Deletes the object. Deleting a missing object is not an error. */
  delete(key: string): Promise<void>;
  /** Every key under `prefix`, in no particular order. */
  list(prefix: string): Promise<string[]>;
}

/** A conditional write lost: the object exists, or changed since it was read. */
export class PreconditionFailedError extends Error {
  constructor(public readonly key: string) {
    super(`Precondition failed for ${key}`);
    this.name = "PreconditionFailedError";
  }
}

/** Storage misconfigured or unreachable. The message never includes keys or secrets. */
export class StorageError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = "StorageError";
  }
}

/**
 * Key segments must be safe to put in a path: generated ids, hex hashes, or
 * course ids that already match COURSE_ID_PATTERN. Anything else is refused,
 * so a key can never contain "/", "..", or other path tricks.
 */
const SAFE_SEGMENT = /^[A-Za-z0-9_-]{1,128}$/;

export function safeSegment(value: string): string {
  if (!SAFE_SEGMENT.test(value)) {
    throw new StorageError("Refused an unsafe storage key segment.");
  }
  return value;
}

/**
 * Read-modify-write with an ETag check, retried when another request wins.
 * `change` gets the current value (or null) and returns the new value, or
 * undefined to leave the object as it is.
 */
export async function updateJson<T>(
  store: ObjectStore,
  key: string,
  parse: (raw: unknown) => T,
  change: (current: T | null) => T | undefined,
  attempts = 5
): Promise<T | null> {
  for (let attempt = 1; ; attempt++) {
    const existing = await store.get(key);
    const current = existing ? parse(JSON.parse(existing.body)) : null;
    const next = change(current);
    if (next === undefined) return current;
    try {
      await store.put(
        key,
        JSON.stringify(next),
        existing ? { ifMatch: existing.etag } : { ifNoneMatch: "*" }
      );
      return next;
    } catch (error) {
      if (error instanceof PreconditionFailedError && attempt < attempts) {
        // Someone else wrote in between. Wait a little and try again.
        await new Promise((resolve) => setTimeout(resolve, 10 * attempt + Math.random() * 20));
        continue;
      }
      throw error;
    }
  }
}
