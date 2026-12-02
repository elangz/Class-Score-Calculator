// @vitest-environment node
import { describe, it, expect, beforeEach } from "vitest";
import { createFilebaseRepo } from "@/lib/storage/filebase-repo";
import { createMemoryStore } from "@/lib/storage/memory-store";
import { hashPassword, verifyPassword, validatePassword } from "./password";
import { hashToken } from "./tokens";
import {
  changePassword,
  deleteUserAsAdmin,
  getUserForSession,
  grantAdmin,
  logIn,
  logOut,
  requestPasswordReset,
  resetPassword,
  signOutOtherSessions,
  signUp,
  RATE_LIMIT_WINDOW_MS,
  RESET_TTL_MS,
  SESSION_TTL_MS,
  type AuthDeps,
} from "./service";

const PASSWORD = "correct horse battery";
const NEW_PASSWORD = "another long password";

function setup() {
  let now = new Date("2026-11-15T12:00:00.000Z");
  const sent: { to: string; url: string }[] = [];
  const store = createMemoryStore();
  const repo = createFilebaseRepo(store, { emailHashSecret: "test-secret-0123456789" });
  const deps: AuthDeps = {
    repo,
    mailer: { sendPasswordReset: async (to, url) => void sent.push({ to, url }) },
    now: () => now,
  };
  const advance = (ms: number) => {
    now = new Date(now.getTime() + ms);
  };
  const lastResetToken = () => new URL(sent[sent.length - 1].url).searchParams.get("token")!;
  return { deps, repo, store, sent, advance, lastResetToken };
}

const resetUrl = (token: string) => `https://example.test/reset-password?token=${token}`;

async function signUpOk(deps: AuthDeps, email = "student@example.com") {
  const result = await signUp(deps, email, PASSWORD);
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

describe("passwords", () => {
  it("hashes with a random salt and verifies", async () => {
    const a = await hashPassword(PASSWORD);
    const b = await hashPassword(PASSWORD);
    expect(a).not.toBe(b);
    expect(a.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword(PASSWORD, a)).toBe(true);
    expect(await verifyPassword("wrong password!!", a)).toBe(false);
  });

  it("rejects malformed stored hashes", async () => {
    expect(await verifyPassword(PASSWORD, "")).toBe(false);
    expect(await verifyPassword(PASSWORD, "bcrypt$abc")).toBe(false);
    expect(await verifyPassword(PASSWORD, "scrypt$x$8$1$c2FsdA==$aGFzaA==")).toBe(false);
  });

  it("enforces length limits", () => {
    expect(validatePassword("short")).toMatch(/at least 10/);
    expect(validatePassword("a".repeat(129))).toMatch(/at most 128/);
    expect(validatePassword(PASSWORD)).toBeNull();
  });
});

describe("sign-up and login", () => {
  let t: ReturnType<typeof setup>;
  beforeEach(() => {
    t = setup();
  });

  it("creates an account, normalizes the email, and starts a session", async () => {
    const session = await signUpOk(t.deps, "  Student@Example.COM ");
    expect(session.user.email).toBe("student@example.com");
    expect(session.user.isAdmin).toBe(false);
    expect(await getUserForSession(t.deps, session.token)).toEqual(session.user);
  });

  it("stores only the hash of the session token", async () => {
    const session = await signUpOk(t.deps);
    const keys = await t.store.list("");
    expect(keys).toContain(`sessions/${hashToken(session.token)}.json`);
    // The raw token appears in no key and no stored object.
    expect(keys.some((k) => k.includes(session.token))).toBe(false);
    for (const key of keys) {
      expect((await t.store.get(key))!.body.includes(session.token)).toBe(false);
    }
    expect(await t.repo.findSession(hashToken(session.token), new Date())).not.toBeNull();
  });

  it("rejects bad input and duplicate emails", async () => {
    expect((await signUp(t.deps, "not-an-email", PASSWORD)).ok).toBe(false);
    expect((await signUp(t.deps, "a@example.com", "short")).ok).toBe(false);
    await signUpOk(t.deps, "a@example.com");
    const dup = await signUp(t.deps, "A@example.com", PASSWORD);
    expect(dup.ok).toBe(false);
  });

  it("logs in with the right password only, with one message for both failures", async () => {
    await signUpOk(t.deps);
    const wrong = await logIn(t.deps, "student@example.com", "wrong password!!", null);
    const unknown = await logIn(t.deps, "nobody@example.com", PASSWORD, null);
    expect(wrong).toEqual(unknown);
    const good = await logIn(t.deps, "STUDENT@example.com", PASSWORD, null);
    expect(good.ok).toBe(true);
  });

  it("expires sessions after 30 days", async () => {
    const session = await signUpOk(t.deps);
    t.advance(SESSION_TTL_MS - 1000);
    expect(await getUserForSession(t.deps, session.token)).not.toBeNull();
    t.advance(2000);
    expect(await getUserForSession(t.deps, session.token)).toBeNull();
  });

  it("logs out", async () => {
    const session = await signUpOk(t.deps);
    await logOut(t.deps, session.token);
    expect(await getUserForSession(t.deps, session.token)).toBeNull();
    expect(await getUserForSession(t.deps, undefined)).toBeNull();
  });
});

describe("rate limits", () => {
  let t: ReturnType<typeof setup>;
  beforeEach(async () => {
    t = setup();
    await signUpOk(t.deps);
  });

  it("locks an email after 5 failed logins, even with the right password", async () => {
    for (let i = 0; i < 5; i++) {
      await logIn(t.deps, "student@example.com", "wrong password!!", null);
    }
    const blocked = await logIn(t.deps, "student@example.com", PASSWORD, null);
    expect(blocked.ok).toBe(false);
    expect(!blocked.ok && blocked.error).toMatch(/Too many attempts/);
  });

  it("unlocks after the 15-minute window", async () => {
    for (let i = 0; i < 5; i++) {
      await logIn(t.deps, "student@example.com", "wrong password!!", null);
    }
    t.advance(RATE_LIMIT_WINDOW_MS);
    expect((await logIn(t.deps, "student@example.com", PASSWORD, null)).ok).toBe(true);
  });

  it("limits by IP across different emails", async () => {
    for (let i = 0; i < 5; i++) {
      await logIn(t.deps, `guess${i}@example.com`, "wrong password!!", "203.0.113.9");
    }
    expect((await logIn(t.deps, "student@example.com", PASSWORD, "203.0.113.9")).ok).toBe(false);
    expect((await logIn(t.deps, "student@example.com", PASSWORD, "198.51.100.1")).ok).toBe(true);
  });

  it("resets the email counter after a successful login", async () => {
    for (let i = 0; i < 4; i++) {
      await logIn(t.deps, "student@example.com", "wrong password!!", null);
    }
    expect((await logIn(t.deps, "student@example.com", PASSWORD, null)).ok).toBe(true);
    for (let i = 0; i < 4; i++) {
      await logIn(t.deps, "student@example.com", "wrong password!!", null);
    }
    expect((await logIn(t.deps, "student@example.com", PASSWORD, null)).ok).toBe(true);
  });
});

describe("password change", () => {
  it("needs the current password and signs out other sessions only", async () => {
    const t = setup();
    const here = await signUpOk(t.deps);
    const other = await logIn(t.deps, "student@example.com", PASSWORD, null);
    if (!other.ok) throw new Error("login failed");

    const wrong = await changePassword(t.deps, here.user.id, here.token, "wrong password!!", NEW_PASSWORD);
    expect(wrong.ok).toBe(false);
    const same = await changePassword(t.deps, here.user.id, here.token, PASSWORD, PASSWORD);
    expect(same.ok).toBe(false);

    const changed = await changePassword(t.deps, here.user.id, here.token, PASSWORD, NEW_PASSWORD);
    expect(changed.ok).toBe(true);
    expect(await getUserForSession(t.deps, here.token)).not.toBeNull();
    expect(await getUserForSession(t.deps, other.value.token)).toBeNull();
    expect((await logIn(t.deps, "student@example.com", PASSWORD, null)).ok).toBe(false);
    expect((await logIn(t.deps, "student@example.com", NEW_PASSWORD, null)).ok).toBe(true);
  });

  it("can sign out other devices without changing the password", async () => {
    const t = setup();
    const here = await signUpOk(t.deps);
    const other = await logIn(t.deps, "student@example.com", PASSWORD, null);
    if (!other.ok) throw new Error("login failed");
    await signOutOtherSessions(t.deps, here.user.id, here.token);
    expect(await getUserForSession(t.deps, here.token)).not.toBeNull();
    expect(await getUserForSession(t.deps, other.value.token)).toBeNull();
  });
});

describe("password reset", () => {
  let t: ReturnType<typeof setup>;
  beforeEach(async () => {
    t = setup();
    await signUpOk(t.deps);
  });

  it("emails a link only for real accounts", async () => {
    await requestPasswordReset(t.deps, "nobody@example.com", null, resetUrl);
    expect(t.sent).toHaveLength(0);
    await requestPasswordReset(t.deps, "Student@example.com", null, resetUrl);
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0].to).toBe("student@example.com");
  });

  it("resets the password once and signs out every session", async () => {
    const session = await logIn(t.deps, "student@example.com", PASSWORD, null);
    if (!session.ok) throw new Error("login failed");
    await requestPasswordReset(t.deps, "student@example.com", null, resetUrl);
    const token = t.lastResetToken();

    expect((await resetPassword(t.deps, token, NEW_PASSWORD)).ok).toBe(true);
    expect(await getUserForSession(t.deps, session.value.token)).toBeNull();
    expect((await logIn(t.deps, "student@example.com", NEW_PASSWORD, null)).ok).toBe(true);

    // Reused link
    expect((await resetPassword(t.deps, token, "yet another password")).ok).toBe(false);
  });

  it("rejects expired and wrong tokens", async () => {
    await requestPasswordReset(t.deps, "student@example.com", null, resetUrl);
    const token = t.lastResetToken();
    expect((await resetPassword(t.deps, "not-a-real-token", NEW_PASSWORD)).ok).toBe(false);
    t.advance(RESET_TTL_MS);
    expect((await resetPassword(t.deps, token, NEW_PASSWORD)).ok).toBe(false);
  });

  it("cancels older links once one is used", async () => {
    await requestPasswordReset(t.deps, "student@example.com", null, resetUrl);
    const first = t.lastResetToken();
    await requestPasswordReset(t.deps, "student@example.com", null, resetUrl);
    const second = t.lastResetToken();
    expect((await resetPassword(t.deps, second, NEW_PASSWORD)).ok).toBe(true);
    expect((await resetPassword(t.deps, first, "yet another password")).ok).toBe(false);
  });

  it("checks the new password before using up the link", async () => {
    await requestPasswordReset(t.deps, "student@example.com", null, resetUrl);
    const token = t.lastResetToken();
    expect((await resetPassword(t.deps, token, "short")).ok).toBe(false);
    expect((await resetPassword(t.deps, token, NEW_PASSWORD)).ok).toBe(true);
  });

  it("stops sending after 5 requests in 15 minutes", async () => {
    for (let i = 0; i < 7; i++) {
      await requestPasswordReset(t.deps, "student@example.com", null, resetUrl);
    }
    expect(t.sent).toHaveLength(5);
  });
});

describe("admin", () => {
  it("only admins can delete others, and never themselves", async () => {
    const t = setup();
    const admin = await signUpOk(t.deps, "admin@example.com");
    const student = await signUpOk(t.deps, "student@example.com");
    await t.repo.upsertCourse(student.user.id, "c1", { name: "Math" }, new Date());

    expect((await deleteUserAsAdmin(t.deps, admin.user, student.user.id)).ok).toBe(false);
    expect((await grantAdmin(t.deps, "ADMIN@example.com")).ok).toBe(true);
    const adminUser = (await getUserForSession(t.deps, admin.token))!;
    expect(adminUser.isAdmin).toBe(true);

    expect((await deleteUserAsAdmin(t.deps, adminUser, adminUser.id)).ok).toBe(false);
    expect((await deleteUserAsAdmin(t.deps, adminUser, student.user.id)).ok).toBe(true);
    expect(await getUserForSession(t.deps, student.token)).toBeNull();
    expect(await t.repo.listCourses(student.user.id)).toEqual([]);
    expect((await t.repo.listUsers()).map((u) => u.email)).toEqual(["admin@example.com"]);
  });

  it("can't grant admin to an unknown email", async () => {
    const t = setup();
    expect((await grantAdmin(t.deps, "nobody@example.com")).ok).toBe(false);
  });
});

describe("course storage", () => {
  it("keeps the newer copy when saves arrive out of order", async () => {
    const t = setup();
    const { user } = await signUpOk(t.deps);
    await t.repo.upsertCourse(user.id, "c1", { name: "New" }, new Date("2026-11-15T12:00:05Z"));
    await t.repo.upsertCourse(user.id, "c1", { name: "Old" }, new Date("2026-11-15T12:00:01Z"));
    const [course] = await t.repo.listCourses(user.id);
    expect(course.data).toEqual({ name: "New" });
  });
});
