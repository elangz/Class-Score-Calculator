import { Suspense } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DeleteUserButton } from "@/components/auth/delete-user-button";
import { getAuthDeps, requireAdmin } from "@/lib/auth/server";

export const metadata = { title: "Admin · Class Score Calculator" };

const dateFormat = new Intl.DateTimeFormat("en-CA", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "America/Toronto",
});

function formatDate(date: Date | null): string {
  return date ? dateFormat.format(date) : "Never";
}

async function UserList({ searchParams }: { searchParams: Promise<{ deleted?: string }> }) {
  const admin = await requireAdmin();
  const [users, { deleted }] = await Promise.all([getAuthDeps().repo.listUsers(), searchParams]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {users.length} account{users.length === 1 ? "" : "s"}
        </CardTitle>
        {deleted && (
          <p role="status" className="text-sm text-muted-foreground">
            Account deleted.
          </p>
        )}
      </CardHeader>
      <CardContent className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
              <th className="py-2 pr-4 font-medium">Email</th>
              <th className="py-2 pr-4 font-medium">Created</th>
              <th className="py-2 pr-4 font-medium">Last sign-in</th>
              <th className="py-2 pr-4 font-medium text-right">Courses</th>
              <th className="py-2 font-medium" />
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-t">
                <td className="py-2 pr-4">
                  <span className="break-all">{user.email}</span>
                  {user.isAdmin && (
                    <Badge variant="secondary" className="ml-2">
                      Admin
                    </Badge>
                  )}
                </td>
                <td className="py-2 pr-4 whitespace-nowrap tabular-nums">{formatDate(user.createdAt)}</td>
                <td className="py-2 pr-4 whitespace-nowrap tabular-nums">{formatDate(user.lastLoginAt)}</td>
                <td className="py-2 pr-4 text-right tabular-nums">{user.courseCount}</td>
                <td className="py-2 text-right">
                  {user.id === admin.id ? (
                    <span className="text-xs text-muted-foreground">You</span>
                  ) : (
                    <DeleteUserButton userId={user.id} email={user.email} courseCount={user.courseCount} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}

export default function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ deleted?: string }>;
}) {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="container mx-auto max-w-4xl px-4 py-8 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-semibold">Admin</h1>
          <Link href="/" className="text-sm text-muted-foreground hover:underline">
            Back to calculator
          </Link>
        </div>
        <Suspense fallback={<p className="text-sm text-muted-foreground">Loading accounts…</p>}>
          <UserList searchParams={searchParams} />
        </Suspense>
      </div>
    </main>
  );
}
