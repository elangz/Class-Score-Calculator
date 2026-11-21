"use client";

import * as React from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  changePasswordAction,
  logInAction,
  requestResetAction,
  resetPasswordAction,
  signOutOthersAction,
  signUpAction,
  type FormState,
} from "@/lib/auth/actions";
import { FormError, FormMessage } from "./auth-card";

const initial: FormState = {};
const MIN = 10;
const MAX = 128;

function Field({
  id,
  label,
  ...props
}: { id: string; label: string } & React.ComponentProps<typeof Input>) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} {...props} />
    </div>
  );
}

export function LogInForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action, pending] = React.useActionState(logInAction, initial);
  return (
    <form action={action} className="space-y-4">
      <FormMessage message={notice} />
      <input type="hidden" name="next" value={next ?? "/"} />
      <Field id="email" label="Email" type="email" autoComplete="email" required autoFocus />
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <Link href="/forgot-password" className="text-xs text-muted-foreground hover:underline">
            Forgot password?
          </Link>
        </div>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      <FormError message={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}

export function SignUpForm() {
  const [state, action, pending] = React.useActionState(signUpAction, initial);
  return (
    <form action={action} className="space-y-4">
      <Field id="email" label="Email" type="email" autoComplete="email" required autoFocus />
      <Field
        id="password"
        label={`Password (at least ${MIN} characters)`}
        type="password"
        autoComplete="new-password"
        minLength={MIN}
        maxLength={MAX}
        required
      />
      <Field
        id="confirmPassword"
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        minLength={MIN}
        maxLength={MAX}
        required
      />
      <FormError message={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = React.useActionState(requestResetAction, initial);
  if (state.message) {
    return <FormMessage message={state.message} />;
  }
  return (
    <form action={action} className="space-y-4">
      <Field id="email" label="Email" type="email" autoComplete="email" required autoFocus />
      <FormError message={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
    </form>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [state, action, pending] = React.useActionState(resetPasswordAction, initial);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="token" value={token} />
      <Field
        id="password"
        label={`New password (at least ${MIN} characters)`}
        type="password"
        autoComplete="new-password"
        minLength={MIN}
        maxLength={MAX}
        required
        autoFocus
      />
      <Field
        id="confirmPassword"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        minLength={MIN}
        maxLength={MAX}
        required
      />
      <FormError message={state.error} />
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Saving…" : "Set new password"}
      </Button>
    </form>
  );
}

export function ChangePasswordForm() {
  const [state, action, pending] = React.useActionState(changePasswordAction, initial);
  const formRef = React.useRef<HTMLFormElement>(null);
  React.useEffect(() => {
    if (state.message) formRef.current?.reset();
  }, [state]);
  return (
    <form ref={formRef} action={action} className="space-y-4">
      <Field
        id="currentPassword"
        label="Current password"
        type="password"
        autoComplete="current-password"
        required
      />
      <Field
        id="newPassword"
        label={`New password (at least ${MIN} characters)`}
        type="password"
        autoComplete="new-password"
        minLength={MIN}
        maxLength={MAX}
        required
      />
      <Field
        id="confirmPassword"
        label="Confirm new password"
        type="password"
        autoComplete="new-password"
        minLength={MIN}
        maxLength={MAX}
        required
      />
      <FormError message={state.error} />
      <FormMessage message={state.message} />
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Change password"}
      </Button>
    </form>
  );
}

export function SignOutOthersForm() {
  const [state, action, pending] = React.useActionState(signOutOthersAction, initial);
  return (
    <form action={action} className="space-y-2">
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Signing out…" : "Sign out of other devices"}
      </Button>
      <FormMessage message={state.message} />
    </form>
  );
}
