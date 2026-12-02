"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { deleteUserAction, type FormState } from "@/lib/auth/actions";
import { FormError } from "./auth-card";

export function DeleteUserButton({
  userId,
  email,
  courseCount,
}: {
  userId: string;
  email: string;
  courseCount: number;
}) {
  const [state, action, pending] = React.useActionState(deleteUserAction, {} as FormState);
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-destructive hover:text-destructive">
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete this account?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes {email} and their {courseCount} saved course
            {courseCount === 1 ? "" : "s"}, and signs them out everywhere. It can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <FormError message={state.error} />
        <form action={action}>
          <input type="hidden" name="userId" value={userId} />
          <AlertDialogFooter>
            <AlertDialogCancel type="button">Cancel</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Deleting…" : "Delete account"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
