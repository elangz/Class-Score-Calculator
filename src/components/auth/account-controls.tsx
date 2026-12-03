"use client";

import * as React from "react";
import Link from "next/link";
import { CloudOff, Cloud, Loader2, LogIn, LogOut, Shield, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCourse } from "@/hooks/use-course";

/** Sign-in link, or the signed-in email with Account, Admin and Sign out. */
export function AccountControls() {
  const { account, isHydrated, signOut } = useCourse();
  const [signingOut, setSigningOut] = React.useState(false);

  if (!isHydrated) return null;

  if (!account) {
    return (
      <Button asChild variant="outline" size="default">
        <Link href="/login">
          <LogIn className="h-4 w-4 mr-1" />
          Sign in
        </Link>
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted-foreground max-w-[14rem] truncate" title={account.email}>
        {account.email}
      </span>
      <Button asChild variant="outline" size="default">
        <Link href="/account">
          <User className="h-4 w-4 mr-1" />
          <span className="hidden sm:inline">Account</span>
        </Link>
      </Button>
      {account.isAdmin && (
        <Button asChild variant="outline" size="default">
          <Link href="/admin">
            <Shield className="h-4 w-4 mr-1" />
            <span className="hidden sm:inline">Admin</span>
          </Link>
        </Button>
      )}
      <Button
        variant="outline"
        size="default"
        disabled={signingOut}
        onClick={async () => {
          setSigningOut(true);
          await signOut();
        }}
      >
        <LogOut className="h-4 w-4 mr-1" />
        <span className="hidden sm:inline">{signingOut ? "Signing out…" : "Sign out"}</span>
      </Button>
    </div>
  );
}

/** Where courses are being saved, and whether the last save worked. */
export function SyncStatusLine() {
  const { isHydrated, storageKind, syncStatus, syncError } = useCourse();
  if (!isHydrated) return null;

  if (syncStatus === "error") {
    return (
      <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
        <CloudOff className="h-3.5 w-3.5 shrink-0" />
        {syncError ?? "Your latest changes couldn't be saved."}
      </p>
    );
  }
  if (storageKind === "local") {
    return (
      <p className="text-xs text-muted-foreground">
        Saved in this browser only.{" "}
        <Link href="/login" className="underline hover:text-foreground">
          Sign in
        </Link>{" "}
        to keep your courses on any device.
      </p>
    );
  }
  return (
    <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
      {syncStatus === "saving" ? (
        <>
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving to your account…
        </>
      ) : (
        <>
          <Cloud className="h-3.5 w-3.5" /> Saved to your account
        </>
      )}
    </p>
  );
}

/**
 * After signing in on a browser that has its own courses, offer to move them
 * into the account. Nothing is uploaded without asking, because the browser
 * could be someone else's shared computer.
 */
export function ImportLocalCoursesBanner() {
  const { pendingImport, importLocalCourses, dismissImport } = useCourse();
  const [busy, setBusy] = React.useState(false);
  const [result, setResult] = React.useState<string | null>(null);

  if (result) {
    return (
      <div role="status" className="rounded-lg border bg-card p-3 text-sm flex items-center justify-between gap-3">
        <span>{result}</span>
        <Button variant="ghost" size="sm" onClick={() => setResult(null)}>
          Dismiss
        </Button>
      </div>
    );
  }
  if (pendingImport.length === 0) return null;

  const n = pendingImport.length;
  const names = pendingImport.map((c) => c.name).join(", ");

  return (
    <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm space-y-2">
      <p>
        You have {n} course{n === 1 ? "" : "s"} saved in this browser ({names}). Add{" "}
        {n === 1 ? "it" : "them"} to your account?
      </p>
      <p className="text-xs text-muted-foreground">
        {n === 1 ? "It's" : "They're"} moved, not copied: {n === 1 ? "it" : "they"} will be removed
        from this browser once saved to your account. If this is someone else&apos;s computer, choose
        Not mine.
      </p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const { imported, failed } = await importLocalCourses();
            setBusy(false);
            setResult(
              failed > 0
                ? `Added ${imported} course${imported === 1 ? "" : "s"}. ${failed} couldn't be saved and ${failed === 1 ? "is" : "are"} still in this browser.`
                : `Added ${imported} course${imported === 1 ? "" : "s"} to your account.`
            );
          }}
        >
          {busy ? "Adding…" : "Add to my account"}
        </Button>
        <Button size="sm" variant="outline" disabled={busy} onClick={dismissImport}>
          Not mine
        </Button>
      </div>
    </div>
  );
}
