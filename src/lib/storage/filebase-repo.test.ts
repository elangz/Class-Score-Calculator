// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { createMemoryStore } from "./memory-store";
import { createFilebaseRepo } from "./filebase-repo";
import { PreconditionFailedError, StorageError, safeSegment, type ObjectStore } from "./object-store";
import { DuplicateEmailError } from "@/lib/auth/types";

const SECRET = "test-secret-0123456789abcdef";
const day = 24 * 60 * 60 * 1000;
const t0 = new Date("2026-12-01T12:00:00.000Z");
const later = (ms: number) => new Date(t0.getTime() + ms);

/** Counts reads and lists, to check lookups never scan the bucket. */
function counting(store: ObjectStore) {
  const calls = { get: 0, list: 0 };
  return {
    calls,
    store: {
      ...store,
      get: (key: string) => (calls.get++, store.get(key)),
      list: (prefix: string) => (calls.list++, store.list(prefix)),
    } as ObjectStore,
  };
}

describe("Filebase repo", () => {
  let memory: ReturnType<typeof createMemoryStore>;
  let repo: ReturnType<typeof createFilebaseRepo>;

  beforeEach(() => {
    memory = createMemoryStore();
    repo = createFilebaseRepo(memory, { emailHashSecret: SECRET });
  });

  describe("users", () => {
    it("creates, finds by id and email, updates and deletes", async () => {
      const id = await repo.createUser("a@example.com", "scrypt$hash", t0);
      expect(id).toMatch(/^usr_[A-Za-z0-9_-]+$/);
      expect((await repo.findUserById(id))?.email).toBe("a@example.com");
      expect((await repo.findUserByEmail("a@example.com"))?.id).toBe(id);

      await repo.updatePassword(id, "scrypt$new");
      await repo.setAdmin(id, true);
      const updated = await repo.findUserById(id);
      expect(updated?.passwordHash).toBe("scrypt$new");
      expect(updated?.isAdmin).toBe(true);

      await repo.deleteUser(id);
      expect(await repo.findUserById(id)).toBeNull();
      expect(await repo.findUserByEmail("a@example.com")).toBeNull();
      // The email is free again.
      expect(await repo.createUser("a@example.com", "scrypt$x", t0)).not.toBe(id);
    });

    it("refuses a second account for the same email, even when both start at once", async () => {
      const results = await Promise.allSettled([
        repo.createUser("race@example.com", "scrypt$1", t0),
        repo.createUser("race@example.com", "scrypt$2", t0),
      ]);
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      const rejected = results.find((r) => r.status === "rejected") as PromiseRejectedResult;
      expect(rejected.reason).toBeInstanceOf(DuplicateEmailError);
      expect((await memory.list("users/")).length).toBe(1);
    });

    it("finds a user by email with exactly two reads and no listing", async () => {
      await repo.createUser("b@example.com", "scrypt$hash", t0);
      const { store, calls } = counting(memory);
      const counted = createFilebaseRepo(store, { emailHashSecret: SECRET });
      await counted.findUserByEmail("b@example.com");
      expect(calls).toEqual({ get: 2, list: 0 });
    });

    it("doesn't put emails in object keys", async () => {
      await repo.createUser("secret.person@example.com", "scrypt$hash", t0);
      const keys = await memory.list("");
      expect(keys.some((k) => k.includes("secret.person") || k.includes("example.com"))).toBe(false);
    });

    it("uses a different index key for a different AUTH_SECRET", () => {
      const other = createFilebaseRepo(memory, { emailHashSecret: "another-secret-0123456789" });
      expect(other.emailKey("a@example.com")).not.toBe(repo.emailKey("a@example.com"));
    });

    it("repairs an email index left behind by a half-finished sign-up", async () => {
      // An index pointing at a user record that was never written.
      await memory.put(repo.emailKey("half@example.com"), JSON.stringify({ userId: "usr_gone" }));
      const id = await repo.createUser("half@example.com", "scrypt$hash", t0);
      expect((await repo.findUserByEmail("half@example.com"))?.id).toBe(id);
    });

    it("refuses to start without a long enough secret", () => {
      expect(() => createFilebaseRepo(memory, { emailHashSecret: "short" })).toThrow(StorageError);
    });

    it("rejects malformed stored data instead of trusting it", async () => {
      const id = await repo.createUser("c@example.com", "scrypt$hash", t0);
      await memory.put(`users/${id}.json`, JSON.stringify({ id, email: 1 }));
      await expect(repo.findUserById(id)).rejects.toThrow(StorageError);
    });

    it("never builds keys from unsafe input", async () => {
      for (const bad of ["../users/x", "a/b", "", "x".repeat(200), "a b"]) {
        expect(() => safeSegment(bad)).toThrow(StorageError);
        await expect(repo.findUserById(bad)).rejects.toThrow(StorageError);
      }
    });

    it("lists users with course counts, newest first", async () => {
      const a = await repo.createUser("old@example.com", "scrypt$h", t0);
      const b = await repo.createUser("new@example.com", "scrypt$h", later(1000));
      await repo.upsertCourse(b, "c1", { name: "A" }, t0);
      await repo.upsertCourse(b, "c2", { name: "B" }, t0);
      const rows = await repo.listUsers();
      expect(rows.map((r) => [r.id, r.courseCount])).toEqual([
        [b, 2],
        [a, 0],
      ]);
    });
  });

  describe("sessions", () => {
    let userId: string;
    beforeEach(async () => {
      userId = await repo.createUser("s@example.com", "scrypt$h", t0);
    });

    it("creates, finds and deletes", async () => {
      await repo.createSession("a".repeat(64), userId, later(day), t0);
      expect((await repo.findSession("a".repeat(64), t0))?.userId).toBe(userId);
      await repo.deleteSession("a".repeat(64));
      expect(await repo.findSession("a".repeat(64), t0)).toBeNull();
    });

    it("refuses and removes an expired session", async () => {
      await repo.createSession("b".repeat(64), userId, later(day), t0);
      expect(await repo.findSession("b".repeat(64), later(day))).toBeNull();
      expect(await memory.get(`sessions/${"b".repeat(64)}.json`)).toBeNull();
    });

    it("ends other sessions but keeps the current one", async () => {
      await repo.createSession("c".repeat(64), userId, later(day), t0);
      await repo.createSession("d".repeat(64), userId, later(day), t0);
      await repo.deleteUserSessions(userId, "c".repeat(64));
      expect(await repo.findSession("c".repeat(64), t0)).not.toBeNull();
      expect(await repo.findSession("d".repeat(64), t0)).toBeNull();
    });

    it("ends every session when no session is kept", async () => {
      await repo.createSession("e".repeat(64), userId, later(day), t0);
      await repo.deleteUserSessions(userId);
      expect(await repo.findSession("e".repeat(64), t0)).toBeNull();
    });

    it("refuses sessions of a deleted user", async () => {
      await repo.createSession("f".repeat(64), userId, later(day), t0);
      await repo.deleteUser(userId);
      expect(await repo.findSession("f".repeat(64), t0)).toBeNull();
    });

    it("checks a session without listing the bucket", async () => {
      await repo.createSession("0".repeat(64), userId, later(day), t0);
      const { store, calls } = counting(memory);
      await createFilebaseRepo(store, { emailHashSecret: SECRET }).findSession("0".repeat(64), t0);
      expect(calls.list).toBe(0);
    });

    it("cleanup deletes only expired sessions and reset links", async () => {
      await repo.createSession("1".repeat(64), userId, later(day), t0);
      await repo.createSession("2".repeat(64), userId, later(3 * day), t0);
      await repo.createPasswordReset("3".repeat(64), userId, later(60_000), t0);
      expect(await repo.deleteExpiredSessions(later(2 * day))).toBe(2);
      expect(await repo.findSession("2".repeat(64), later(2 * day))).not.toBeNull();
    });
  });

  describe("password resets", () => {
    let userId: string;
    beforeEach(async () => {
      userId = await repo.createUser("r@example.com", "scrypt$h", t0);
    });

    it("works once", async () => {
      await repo.createPasswordReset("a".repeat(64), userId, later(60_000), t0);
      expect(await repo.consumePasswordReset("a".repeat(64), t0)).toBe(userId);
      expect(await repo.consumePasswordReset("a".repeat(64), t0)).toBeNull();
    });

    it("works only once when used twice at the same moment", async () => {
      await repo.createPasswordReset("b".repeat(64), userId, later(60_000), t0);
      const results = await Promise.all([
        repo.consumePasswordReset("b".repeat(64), t0),
        repo.consumePasswordReset("b".repeat(64), t0),
      ]);
      expect(results.filter((r) => r === userId)).toHaveLength(1);
    });

    it("refuses expired and unknown links", async () => {
      await repo.createPasswordReset("c".repeat(64), userId, later(60_000), t0);
      expect(await repo.consumePasswordReset("c".repeat(64), later(60_000))).toBeNull();
      expect(await repo.consumePasswordReset("d".repeat(64), t0)).toBeNull();
    });

    it("cancels older links without having to find them", async () => {
      await repo.createPasswordReset("e".repeat(64), userId, later(60_000), t0);
      await repo.invalidatePasswordResets(userId, later(1000));
      await repo.createPasswordReset("f".repeat(64), userId, later(60_000), later(2000));
      expect(await repo.consumePasswordReset("e".repeat(64), later(3000))).toBeNull();
      expect(await repo.consumePasswordReset("f".repeat(64), later(3000))).toBe(userId);
    });
  });

  describe("rate limits", () => {
    it("counts within a window and resets after it, even with parallel attempts", async () => {
      await Promise.all(Array.from({ length: 4 }, () => repo.incrementRateLimit("k", t0, 60_000)));
      expect(await repo.getRateLimitCount("k", t0, 60_000)).toBe(4);
      expect(await repo.getRateLimitCount("k", later(60_000), 60_000)).toBe(0);
      await repo.incrementRateLimit("k", later(60_000), 60_000);
      expect(await repo.getRateLimitCount("k", later(60_000), 60_000)).toBe(1);
      await repo.clearRateLimit("k");
      expect(await repo.getRateLimitCount("k", later(60_000), 60_000)).toBe(0);
    });
  });

  describe("courses", () => {
    it("keeps the newer copy when saves arrive out of order", async () => {
      const id = await repo.createUser("co@example.com", "scrypt$h", t0);
      await repo.upsertCourse(id, "c1", { name: "New" }, later(5000));
      await repo.upsertCourse(id, "c1", { name: "Old" }, later(1000));
      expect((await repo.listCourses(id))[0].data).toEqual({ name: "New" });
      expect(await repo.countCourses(id)).toBe(1);
      await repo.deleteCourse(id, "c1");
      expect(await repo.listCourses(id)).toEqual([]);
    });

    it("deleting a user deletes their courses", async () => {
      const id = await repo.createUser("del@example.com", "scrypt$h", t0);
      await repo.upsertCourse(id, "c1", { name: "A" }, t0);
      await repo.deleteUser(id);
      expect(await memory.list("courses/")).toEqual([]);
    });
  });

  describe("memory store", () => {
    it("enforces conditional writes like S3", async () => {
      const etag = await memory.put("x.json", "1", { ifNoneMatch: "*" });
      await expect(memory.put("x.json", "2", { ifNoneMatch: "*" })).rejects.toBeInstanceOf(PreconditionFailedError);
      await expect(memory.put("x.json", "2", { ifMatch: '"stale"' })).rejects.toBeInstanceOf(PreconditionFailedError);
      await memory.put("x.json", "2", { ifMatch: etag });
      expect((await memory.get("x.json"))?.body).toBe("2");
    });
  });
});
