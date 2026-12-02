/**
 * AuthRepo on object storage (Filebase in production).
 *
 * Layout. Every key segment is a generated id, a hex hash, or a course id that
 * passed COURSE_ID_PATTERN, checked again by safeSegment():
 *   users/{userId}.json               the account
 *   email-index/{emailHash}.json      email -> userId. Created with
 *                                      If-None-Match, which keeps emails unique.
 *   sessions/{tokenHash}.json         a session. Keyed by the token's hash, so
 *                                      the bucket never holds a usable token.
 *   password-resets/{tokenHash}.json  a reset link, hashed for the same reason
 *   rate-limits/{keyHash}.json        attempt counters
 *   courses/{userId}/{courseId}.json  saved courses
 *
 * Signing in reads exactly two objects (email index, then user). Nothing on
 * the sign-in, session or reset paths lists the bucket. Ending every session
 * or reset link for a user is done by bumping counters on the user record, so
 * it doesn't have to find them.
 */
import { createHmac, randomBytes } from "node:crypto";
import { z } from "zod";
import {
  PreconditionFailedError,
  StorageError,
  safeSegment,
  updateJson,
  type ObjectStore,
} from "./object-store";
import { hashToken } from "@/lib/auth/tokens";
import {
  DuplicateEmailError,
  type AdminUserRow,
  type AuthRepo,
  type StoredCourse,
  type UserRecord,
} from "@/lib/auth/types";

// ============================================================================
// STORED SHAPES
// ============================================================================

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Invalid date");

const UserDoc = z.object({
  id: z.string(),
  email: z.string(),
  passwordHash: z.string(),
  isAdmin: z.boolean(),
  createdAt: isoDate,
  updatedAt: isoDate,
  lastLoginAt: isoDate.nullable(),
  /** Sessions made before this version were ended by a password change. */
  sessionVersion: z.number().int().nonnegative(),
  /** Reset links made at or before this time were cancelled. */
  resetsValidAfter: isoDate.nullable(),
});
type UserDoc = z.infer<typeof UserDoc>;

const EmailIndexDoc = z.object({ userId: z.string() });

const SessionDoc = z.object({
  userId: z.string(),
  sessionVersion: z.number().int().nonnegative(),
  createdAt: isoDate,
  expiresAt: isoDate,
});

const ResetDoc = z.object({
  userId: z.string(),
  createdAt: isoDate,
  expiresAt: isoDate,
  usedAt: isoDate.nullable(),
});

const RateLimitDoc = z.object({ windowStart: isoDate, count: z.number().int().nonnegative() });

const CourseDoc = z.object({ courseId: z.string(), updatedAt: isoDate, data: z.unknown() });

// ============================================================================
// KEYS
// ============================================================================

const userKey = (id: string) => `users/${safeSegment(id)}.json`;
const sessionKey = (tokenHash: string) => `sessions/${safeSegment(tokenHash)}.json`;
const resetKey = (tokenHash: string) => `password-resets/${safeSegment(tokenHash)}.json`;
const limitKey = (key: string) => `rate-limits/${hashToken(key)}.json`;
const coursePrefix = (userId: string) => `courses/${safeSegment(userId)}/`;
const courseKey = (userId: string, courseId: string) =>
  `${coursePrefix(userId)}${safeSegment(courseId)}.json`;

const idFromKey = (key: string, prefix: string) => key.slice(prefix.length, -".json".length);

export function newUserId(): string {
  return `usr_${randomBytes(12).toString("base64url")}`;
}

// ============================================================================
// REPO
// ============================================================================

export interface FilebaseRepoOptions {
  /**
   * Secret for hashing emails into index keys, so the bucket listing doesn't
   * reveal who has an account. Must never change once accounts exist.
   */
  emailHashSecret: string;
}

export function createFilebaseRepo(store: ObjectStore, options: FilebaseRepoOptions): AuthRepo & {
  /** Used by the migration script to keep a user's legacy id. */
  createUserWithId(id: string, email: string, passwordHash: string, createdAt: Date, isAdmin: boolean): Promise<"created" | "exists">;
  emailKey(email: string): string;
} {
  if (options.emailHashSecret.length < 16) {
    throw new StorageError("AUTH_SECRET must be at least 16 characters.");
  }

  const emailKey = (email: string) =>
    `email-index/${createHmac("sha256", options.emailHashSecret).update(email).digest("hex")}.json`;

  async function readJson<T>(key: string, schema: z.ZodType<T>): Promise<{ value: T; etag: string } | null> {
    const object = await store.get(key);
    if (!object) return null;
    const parsed = schema.safeParse(JSON.parse(object.body));
    if (!parsed.success) throw new StorageError(`Stored data at ${key.split("/")[0]}/ is malformed.`);
    return { value: parsed.data, etag: object.etag };
  }

  const readUser = async (id: string) => (await readJson(userKey(id), UserDoc))?.value ?? null;

  function toRecord(doc: UserDoc): UserRecord {
    return {
      id: doc.id,
      email: doc.email,
      passwordHash: doc.passwordHash,
      isAdmin: doc.isAdmin,
      createdAt: new Date(doc.createdAt),
      lastLoginAt: doc.lastLoginAt ? new Date(doc.lastLoginAt) : null,
    };
  }

  /** Change a user record with an ETag check. No-op if the user is gone. */
  async function updateUser(id: string, change: (doc: UserDoc) => UserDoc): Promise<UserDoc | null> {
    return updateJson(store, userKey(id), (raw) => UserDoc.parse(raw), (doc) =>
      doc ? { ...change(doc), updatedAt: new Date().toISOString() } : undefined
    );
  }

  async function createUserDoc(doc: UserDoc): Promise<"created" | "exists"> {
    // Claim the email first. If-None-Match makes this the uniqueness check.
    try {
      await store.put(emailKey(doc.email), JSON.stringify({ userId: doc.id }), { ifNoneMatch: "*" });
    } catch (error) {
      if (!(error instanceof PreconditionFailedError)) throw error;
      const owner = await readJson(emailKey(doc.email), EmailIndexDoc);
      // An index left behind by a sign-up that failed half-way, or a
      // migration being re-run, can be repaired.
      if (owner && owner.value.userId !== doc.id && (await readUser(owner.value.userId))) {
        throw new DuplicateEmailError();
      }
      if (owner?.value.userId === doc.id && (await readUser(doc.id))) return "exists";
      await store.put(emailKey(doc.email), JSON.stringify({ userId: doc.id }), owner ? { ifMatch: owner.etag } : { ifNoneMatch: "*" });
    }
    try {
      await store.put(userKey(doc.id), JSON.stringify(doc), { ifNoneMatch: "*" });
    } catch (error) {
      if (error instanceof PreconditionFailedError) return "exists";
      throw error;
    }
    return "created";
  }

  return {
    emailKey,

    async findUserByEmail(email) {
      const index = await readJson(emailKey(email), EmailIndexDoc);
      if (!index) return null;
      const user = await readUser(index.value.userId);
      // Ignore an index whose user is gone or now has another email.
      return user && user.email === email ? toRecord(user) : null;
    },

    async findUserById(id) {
      const user = await readUser(id);
      return user ? toRecord(user) : null;
    },

    async createUser(email, passwordHash, now) {
      const id = newUserId();
      const at = now.toISOString();
      await createUserDoc({
        id, email, passwordHash, isAdmin: false, createdAt: at, updatedAt: at,
        lastLoginAt: null, sessionVersion: 0, resetsValidAfter: null,
      });
      return id;
    },

    async createUserWithId(id, email, passwordHash, createdAt, isAdmin) {
      const at = createdAt.toISOString();
      return createUserDoc({
        id, email, passwordHash, isAdmin, createdAt: at, updatedAt: new Date().toISOString(),
        lastLoginAt: null, sessionVersion: 0, resetsValidAfter: null,
      });
    },

    async updatePassword(userId, passwordHash) {
      await updateUser(userId, (doc) => ({ ...doc, passwordHash }));
    },

    async setLastLogin(userId, now) {
      await updateUser(userId, (doc) => ({ ...doc, lastLoginAt: now.toISOString() }));
    },

    async setAdmin(userId, isAdmin) {
      await updateUser(userId, (doc) => ({ ...doc, isAdmin }));
    },

    async deleteUser(userId) {
      const user = await readUser(userId);
      if (!user) return;
      // Delete the user record first: their sessions stop working right away.
      await store.delete(userKey(userId));
      const index = await readJson(emailKey(user.email), EmailIndexDoc);
      if (index?.value.userId === userId) await store.delete(emailKey(user.email));
      for (const key of await store.list(coursePrefix(userId))) await store.delete(key);
    },

    async listUsers() {
      // Admin page only. Lists users/ and counts each user's courses.
      const keys = await store.list("users/");
      const rows = await Promise.all(
        keys.map(async (key): Promise<AdminUserRow | null> => {
          const user = await readUser(idFromKey(key, "users/"));
          if (!user) return null;
          return {
            ...toRecord(user),
            courseCount: (await store.list(coursePrefix(user.id))).length,
          };
        })
      );
      return rows
        .filter((row): row is AdminUserRow => row !== null)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },

    async createSession(tokenHash, userId, expiresAt, now) {
      const user = await readUser(userId);
      if (!user) throw new StorageError("Can't start a session for a missing user.");
      await store.put(
        sessionKey(tokenHash),
        JSON.stringify({
          userId,
          sessionVersion: user.sessionVersion,
          createdAt: now.toISOString(),
          expiresAt: expiresAt.toISOString(),
        }),
        { ifNoneMatch: "*" }
      );
    },

    async findSession(tokenHash, now) {
      const session = await readJson(sessionKey(tokenHash), SessionDoc);
      if (!session) return null;
      const expiresAt = new Date(session.value.expiresAt);
      const user = expiresAt > now ? await readUser(session.value.userId) : null;
      if (!user || user.sessionVersion !== session.value.sessionVersion) {
        // Expired, deleted user, or ended by a password change: clean it up.
        await store.delete(sessionKey(tokenHash));
        return null;
      }
      return { userId: session.value.userId, expiresAt };
    },

    async deleteSession(tokenHash) {
      await store.delete(sessionKey(tokenHash));
    },

    async deleteUserSessions(userId, keepTokenHash) {
      const updated = await updateUser(userId, (doc) => ({
        ...doc,
        sessionVersion: doc.sessionVersion + 1,
      }));
      if (!updated || !keepTokenHash) return;
      // Move the current session to the new version so it stays signed in.
      await updateJson(store, sessionKey(keepTokenHash), (raw) => SessionDoc.parse(raw), (session) =>
        session && session.userId === userId
          ? { ...session, sessionVersion: updated.sessionVersion }
          : undefined
      );
    },

    async deleteExpiredSessions(now) {
      // Run by the daily cleanup job, never on a request path.
      let deleted = 0;
      for (const [prefix, schema] of [
        ["sessions/", SessionDoc],
        ["password-resets/", ResetDoc],
      ] as const) {
        for (const key of await store.list(prefix)) {
          const doc = await readJson(key, schema as z.ZodType<{ expiresAt: string }>).catch(() => null);
          if (!doc || new Date(doc.value.expiresAt) <= now) {
            await store.delete(key);
            deleted += 1;
          }
        }
      }
      return deleted;
    },

    async createPasswordReset(tokenHash, userId, expiresAt, now) {
      await store.put(
        resetKey(tokenHash),
        JSON.stringify({
          userId,
          createdAt: now.toISOString(),
          expiresAt: expiresAt.toISOString(),
          usedAt: null,
        }),
        { ifNoneMatch: "*" }
      );
    },

    async consumePasswordReset(tokenHash, now) {
      const reset = await readJson(resetKey(tokenHash), ResetDoc);
      if (!reset || reset.value.usedAt || new Date(reset.value.expiresAt) <= now) return null;

      const user = await readUser(reset.value.userId);
      if (!user) return null;
      if (user.resetsValidAfter && new Date(reset.value.createdAt) <= new Date(user.resetsValidAfter)) {
        return null;
      }

      // If-Match is the atomic step: only one request can mark it used.
      try {
        await store.put(
          resetKey(tokenHash),
          JSON.stringify({ ...reset.value, usedAt: now.toISOString() }),
          { ifMatch: reset.etag }
        );
      } catch (error) {
        if (error instanceof PreconditionFailedError) return null;
        throw error;
      }
      return reset.value.userId;
    },

    async invalidatePasswordResets(userId, now) {
      await updateUser(userId, (doc) => ({ ...doc, resetsValidAfter: now.toISOString() }));
    },

    async getRateLimitCount(key, now, windowMs) {
      const limit = await readJson(limitKey(key), RateLimitDoc);
      if (!limit) return 0;
      const ended = new Date(limit.value.windowStart).getTime() + windowMs <= now.getTime();
      return ended ? 0 : limit.value.count;
    },

    async incrementRateLimit(key, now, windowMs) {
      await updateJson(store, limitKey(key), (raw) => RateLimitDoc.parse(raw), (limit) => {
        const ended =
          !limit || new Date(limit.windowStart).getTime() + windowMs <= now.getTime();
        return ended
          ? { windowStart: now.toISOString(), count: 1 }
          : { ...limit, count: limit.count + 1 };
      });
    },

    async clearRateLimit(key) {
      await store.delete(limitKey(key));
    },

    async listCourses(userId) {
      const keys = await store.list(coursePrefix(userId));
      const docs = await Promise.all(keys.map((key) => readJson(key, CourseDoc)));
      return docs
        .filter((doc): doc is NonNullable<typeof doc> => doc !== null)
        .map(
          ({ value }): StoredCourse => ({
            courseId: value.courseId,
            data: value.data,
            updatedAt: new Date(value.updatedAt),
          })
        )
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    },

    async countCourses(userId) {
      return (await store.list(coursePrefix(userId))).length;
    },

    async upsertCourse(userId, courseId, data, updatedAt) {
      // Keep whichever copy is newer, as the MySQL version did.
      await updateJson(store, courseKey(userId, courseId), (raw) => CourseDoc.parse(raw), (current) =>
        current && new Date(current.updatedAt) > updatedAt
          ? undefined
          : { courseId, updatedAt: updatedAt.toISOString(), data }
      );
    },

    async deleteCourse(userId, courseId) {
      await store.delete(courseKey(userId, courseId));
    },
  };
}
