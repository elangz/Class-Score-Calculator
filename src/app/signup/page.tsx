import Link from "next/link";
import { AuthCard } from "@/components/auth/auth-card";
import { SignUpForm } from "@/components/auth/forms";

export const metadata = { title: "Create account · Class Score Calculator" };

export default function SignUpPage() {
  return (
    <AuthCard
      title="Create an account"
      description="Your courses will be saved to your account. You can still use the calculator without one."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="underline hover:text-foreground">
            Sign in
          </Link>
        </>
      }
    >
      <SignUpForm />
    </AuthCard>
  );
}
