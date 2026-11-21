import { Suspense } from "react";
import Link from "next/link";
import { AuthCard, FormError } from "@/components/auth/auth-card";
import { ResetPasswordForm } from "@/components/auth/forms";

export const metadata = { title: "Choose a new password · Class Score Calculator" };

async function ResetFormWithToken({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (typeof token !== "string" || token.length === 0) {
    return (
      <FormError message="This link is missing its reset token. Open the link from your email again, or request a new one." />
    );
  }
  return <ResetPasswordForm token={token} />;
}

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  return (
    <AuthCard
      title="Choose a new password"
      description="This signs you out on every device."
      footer={
        <Link href="/forgot-password" className="underline hover:text-foreground">
          Request a new link
        </Link>
      }
    >
      <Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
        <ResetFormWithToken searchParams={searchParams} />
      </Suspense>
    </AuthCard>
  );
}
