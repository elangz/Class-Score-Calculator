import { Suspense } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ChangePasswordForm, SignOutOthersForm } from "@/components/auth/forms";
import { logOutAction } from "@/lib/auth/actions";
import { requireUser } from "@/lib/auth/server";

export const metadata = { title: "Account · Class Score Calculator" };

async function AccountDetails() {
  const user = await requireUser();
  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Signed in</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>
            You&apos;re signed in as <span className="font-medium">{user.email}</span>.
          </p>
          <div className="flex flex-wrap gap-2">
            {user.isAdmin && (
              <Button asChild variant="outline">
                <Link href="/admin">Admin</Link>
              </Button>
            )}
            <form action={logOutAction}>
              <Button type="submit" variant="outline">
                Sign out
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Change password</CardTitle>
        </CardHeader>
        <CardContent>
          <ChangePasswordForm />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Other devices</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p className="text-muted-foreground">
            Sign out everywhere except this browser, for example after using a shared computer.
          </p>
          <SignOutOthersForm />
        </CardContent>
      </Card>
    </>
  );
}

export default function AccountPage() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto max-w-xl px-4 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Account</h1>
          <Link href="/" className="text-sm text-muted-foreground hover:underline">
            Back to calculator
          </Link>
        </div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
          <AccountDetails />
        </Suspense>
      </div>
    </main>
  );
}
