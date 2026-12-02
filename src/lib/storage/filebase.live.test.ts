// @vitest-environment node
/**
 * Checks that a real Filebase bucket supports what the app relies on:
 * conditional writes and read-after-write. Skipped unless these are set:
 *
 *   FILEBASE_TEST_BUCKET, FILEBASE_ACCESS_KEY, FILEBASE_SECRET_KEY
 *
 * Use a bucket you don't mind tests writing to. Everything it writes is under
 * a random "live-test-…/" prefix and is deleted afterwards.
 */
import { describe, it, expect, afterAll } from "vitest";
import { randomBytes } from "node:crypto";
import { createFilebaseStore } from "./filebase";
import { PreconditionFailedError } from "./object-store";

const bucket = process.env.FILEBASE_TEST_BUCKET;
const ready = Boolean(bucket && process.env.FILEBASE_ACCESS_KEY && process.env.FILEBASE_SECRET_KEY);

describe.skipIf(!ready)("live Filebase bucket", () => {
  const store = ready
    ? createFilebaseStore({
        FILEBASE_ACCESS_KEY: process.env.FILEBASE_ACCESS_KEY!,
        FILEBASE_SECRET_KEY: process.env.FILEBASE_SECRET_KEY!,
        FILEBASE_BUCKET: bucket!,
        FILEBASE_ENDPOINT: process.env.FILEBASE_ENDPOINT ?? "https://s3.filebase.com",
      })
    : null!;
  const prefix = `live-test-${randomBytes(6).toString("hex")}/`;

  afterAll(async () => {
    if (!ready) return;
    for (const key of await store.list(prefix)) await store.delete(key);
  });

  it("reads back a write immediately", async () => {
    await store.put(`${prefix}a.json`, '{"n":1}');
    expect((await store.get(`${prefix}a.json`))?.body).toBe('{"n":1}');
    expect(await store.get(`${prefix}missing.json`)).toBeNull();
  }, 30_000);

  it("refuses If-None-Match on an existing object", async () => {
    await store.put(`${prefix}b.json`, "1", { ifNoneMatch: "*" });
    await expect(store.put(`${prefix}b.json`, "2", { ifNoneMatch: "*" })).rejects.toBeInstanceOf(
      PreconditionFailedError
    );
    expect((await store.get(`${prefix}b.json`))?.body).toBe("1");
  }, 30_000);

  it("refuses If-Match with a stale ETag", async () => {
    const etag = await store.put(`${prefix}c.json`, "1");
    await store.put(`${prefix}c.json`, "2", { ifMatch: etag });
    await expect(store.put(`${prefix}c.json`, "3", { ifMatch: etag })).rejects.toBeInstanceOf(
      PreconditionFailedError
    );
    expect((await store.get(`${prefix}c.json`))?.body).toBe("2");
  }, 30_000);

  it("lists by prefix and deletes", async () => {
    expect((await store.list(prefix)).length).toBeGreaterThanOrEqual(3);
    await store.delete(`${prefix}a.json`);
    expect(await store.get(`${prefix}a.json`)).toBeNull();
  }, 30_000);
});
