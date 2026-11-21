import { Suspense } from "react";
import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { LogInForm } from "@/components/auth/forms";

export const metadata = { title: "Sign in · Class Score Calculator" };

async function LogInFormWithParams({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  const { next, reset } = await searchParams;
  return (
    <LogInForm
      next={typeof next === "string" ? next : undefined}
      notice={reset ? "Your password has been reset. Sign in with the new one." : undefined}
    />
  );
}

export default function LogInPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string }>;
}) {
  return (
    <AuthCard
      title="Sign in"
      description="Save your courses to your account and open them on any device."
      footer={
        <>
          No account yet?{" "}
          <Link href="/signup" className="underline hover:text-foreground">
            Create one
          </Link>
        </>
      }
    >
      <Suspense fallback={<LogInForm />}>
        <LogInFormWithParams
          searchParams={searchParams}
        />
      </Suspense>
    </AuthCard>
  );
}
