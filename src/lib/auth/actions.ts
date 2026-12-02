"use server";

/**
 * Server Actions for the account forms. Next.js checks that each request
 * comes from this site's own origin, which protects these from CSRF.
 * Every action re-checks the session itself; the proxy redirect is only UX.
 */
import { redirect } from "next/navigation";
import {
  buildResetUrl,
  clearSessionCookie,
  getAuthDeps,
  getClientIp,
  getSessionToken,
  requireAdmin,
  requireUser,
  setSessionCookie,
} from "./server";
import {
  changePassword,
  deleteUserAsAdmin,
  logIn,
  logOut,
  requestPasswordReset,
  resetPassword,
  signOutOtherSessions,
  signUp,
} from "./service";

export interface FormState {
  error?: string;
  message?: string;
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function logAuthActionFailure(action: "sign-up" | "sign-in", error: unknown): void {
  // Keep credentials, email addresses, and SDK request details out of logs.
  const message = error instanceof Error ? error.message : "Unknown server error";
  console.error(`[auth] ${action} failed: ${message}`);
}

/** Only follow `next` if it's a path on this site, never another domain. */
function safeNext(value: string): string {
  return value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\") ? value : "/";
}

export async function signUpAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = field(formData, "password");
  if (password !== field(formData, "confirmPassword")) {
    return { error: "The passwords don't match." };
  }
  try {
    const result = await signUp(getAuthDeps(), field(formData, "email"), password);
    if (!result.ok) return { error: result.error };
    await setSessionCookie(result.value);
    redirect("/?signedIn=1");
  } catch (error) {
    // Next's redirect is represented by a thrown internal signal; let it pass.
    if (error && typeof error === "object" && "digest" in error) throw error;
    logAuthActionFailure("sign-up", error);
    return { error: "Sign-up is temporarily unavailable. Check the site's storage configuration and try again." };
  }
}

export async function logInAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const result = await logIn(
      getAuthDeps(),
      field(formData, "email"),
      field(formData, "password"),
      await getClientIp()
    );
    if (!result.ok) return { error: result.error };
    await setSessionCookie(result.value);
    const next = safeNext(field(formData, "next"));
    redirect(next === "/" ? "/?signedIn=1" : next);
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error) throw error;
    logAuthActionFailure("sign-in", error);
    return { error: "Sign-in is temporarily unavailable. Check the site's storage configuration and try again." };
  }
}

export async function logOutAction(): Promise<void> {
  const token = await getSessionToken();
  if (token) await logOut(getAuthDeps(), token);
  await clearSessionCookie();
  redirect("/");
}

export async function requestResetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    await requestPasswordReset(
      getAuthDeps(),
      field(formData, "email"),
      await getClientIp(),
      buildResetUrl
    );
  } catch (error) {
    // Log the real cause but keep the same reply, so the page never
    // reveals whether an account exists.
    console.error("Password reset email failed:", error);
  }
  return {
    message:
      "If that email has an account, we've sent a link to reset the password. It works for 1 hour.",
  };
}

export async function resetPasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const password = field(formData, "password");
  if (password !== field(formData, "confirmPassword")) {
    return { error: "The passwords don't match." };
  }
  const result = await resetPassword(getAuthDeps(), field(formData, "token"), password);
  if (!result.ok) return { error: result.error };
  // The reset signed out every session, including this browser's.
  await clearSessionCookie();
  redirect("/login?reset=1");
}

export async function changePasswordAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireUser();
  const token = await getSessionToken();
  if (!token) redirect("/login");
  const newPassword = field(formData, "newPassword");
  if (newPassword !== field(formData, "confirmPassword")) {
    return { error: "The new passwords don't match." };
  }
  const result = await changePassword(
    getAuthDeps(),
    user.id,
    token,
    field(formData, "currentPassword"),
    newPassword
  );
  if (!result.ok) return { error: result.error };
  return { message: "Password changed. Other devices have been signed out." };
}

export async function signOutOthersAction(): Promise<FormState> {
  const user = await requireUser();
  const token = await getSessionToken();
  if (!token) redirect("/login");
  await signOutOtherSessions(getAuthDeps(), user.id, token);
  return { message: "Signed out of every other device." };
}

export async function deleteUserAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireAdmin();
  const targetId = field(formData, "userId");
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(targetId)) return { error: "Unknown account." };
  const result = await deleteUserAsAdmin(getAuthDeps(), admin, targetId);
  if (!result.ok) return { error: result.error };
  redirect("/admin?deleted=1");
}
