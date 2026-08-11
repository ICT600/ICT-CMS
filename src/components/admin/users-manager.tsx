"use client";

import { useRouter } from "next/navigation";
import { useActionState, useState, useTransition } from "react";

import {
  addUserAction,
  changePasswordAction,
  deleteUserAction,
  type PasswordFormState,
  type UserFormState,
} from "@/app/admin/users/actions";
import { Button, buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, FormError, inputClassName } from "@/components/ui/form";
import { MIN_PASSWORD_LENGTH } from "@/lib/auth/policy";

export type AdminUser = {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  isYou: boolean;
};

/**
 * The users screen.
 *
 * Everyone listed here is an administrator — there are no roles — so the only
 * distinction the UI draws is which account is yours.
 */
export function UsersManager({ users }: { users: AdminUser[] }) {
  const isLastAccount = users.length <= 1;

  return (
    <div className="space-y-8">
      <section>
        <h2 className="text-sm font-semibold text-neutral-900">
          Administrators
        </h2>
        <p className="mt-1 text-sm text-neutral-500">
          Everyone here can sign in and change anything. There are no roles yet.
        </p>

        <div className="mt-4 space-y-3">
          {users.map((user) => (
            <UserRow key={user.id} user={user} isLastAccount={isLastAccount} />
          ))}
        </div>
      </section>

      <AddUserForm />
      <ChangePasswordForm />
    </div>
  );
}

function UserRow({
  user,
  isLastAccount,
}: {
  user: AdminUser;
  isLastAccount: boolean;
}) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-neutral-900">
            {user.name ?? user.email}
            {user.isYou ? (
              <span className="ml-2 rounded bg-neutral-100 px-1.5 py-0.5 text-xs font-normal text-neutral-600">
                you
              </span>
            ) : null}
          </p>
          <p className="truncate text-xs text-neutral-500">
            {user.name ? `${user.email} · ` : ""}added {user.createdAt}
          </p>
        </div>

        <button
          type="button"
          disabled={pending || isLastAccount}
          title={
            isLastAccount
              ? "The only account cannot be deleted — you would be locked out."
              : undefined
          }
          onClick={() => {
            const warning = user.isYou
              ? "Delete your own account? You will be signed out immediately."
              : `Delete ${user.email}? Any session they have is ended at once.`;

            if (!window.confirm(warning)) return;

            startTransition(async () => {
              const result = await deleteUserAction(user.id);
              if (!result.ok) {
                setError(result.message ?? "Could not delete that account.");
                return;
              }
              // Deleting yourself ends the session server-side, so move to
              // the login page rather than leaving a dead admin on screen.
              if (user.isYou) router.push("/login");
            });
          }}
          className={`${buttonStyles.danger} disabled:cursor-not-allowed disabled:opacity-40`}
        >
          {pending ? "Removing…" : "Remove"}
        </button>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {error}
        </p>
      ) : null}
    </Card>
  );
}

function AddUserForm() {
  const [state, formAction, pending] = useActionState<UserFormState, FormData>(
    addUserAction,
    { status: "idle" }
  );

  return (
    <section>
      <h2 className="text-sm font-semibold text-neutral-900">
        Add an administrator
      </h2>
      <p className="mt-1 text-sm text-neutral-500">
        You set their first password and pass it on. There is no invitation
        email — this CMS does not send mail.
      </p>

      <form action={formAction} className="mt-4 space-y-5">
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "saved" ? (
          <p
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm text-green-800"
          >
            {state.message}
          </p>
        ) : null}

        <Card className="space-y-5 p-5">
          <Field label="Email" htmlFor="new-email">
            <input
              id="new-email"
              name="email"
              type="email"
              required
              defaultValue={state.values?.email ?? ""}
              autoComplete="off"
              className={inputClassName}
            />
          </Field>

          <Field label="Name" htmlFor="new-name" hint="Optional.">
            <input
              id="new-name"
              name="name"
              type="text"
              defaultValue={state.values?.name ?? ""}
              autoComplete="off"
              className={inputClassName}
            />
          </Field>

          <Field
            label="First password"
            htmlFor="new-password"
            hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          >
            <input
              id="new-password"
              name="password"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              className={inputClassName}
            />
          </Field>
        </Card>

        <Button type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add administrator"}
        </Button>
      </form>
    </section>
  );
}

function ChangePasswordForm() {
  const [state, formAction, pending] = useActionState<
    PasswordFormState,
    FormData
  >(changePasswordAction, { status: "idle" });

  return (
    <section>
      <h2 className="text-sm font-semibold text-neutral-900">
        Change your password
      </h2>

      <form action={formAction} className="mt-4 space-y-5">
        {state.status === "error" ? <FormError message={state.message} /> : null}
        {state.status === "saved" ? (
          <p
            role="status"
            className="rounded-lg border border-green-200 bg-green-50 px-3.5 py-2.5 text-sm text-green-800"
          >
            {state.message}
          </p>
        ) : null}

        <Card className="space-y-5 p-5">
          <Field
            label="Current password"
            htmlFor="currentPassword"
            hint="Required, so a borrowed screen cannot lock you out of your own CMS."
          >
            <input
              id="currentPassword"
              name="currentPassword"
              type="password"
              required
              autoComplete="current-password"
              className={inputClassName}
            />
          </Field>

          <Field
            label="New password"
            htmlFor="newPassword"
            hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          >
            <input
              id="newPassword"
              name="newPassword"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              className={inputClassName}
            />
          </Field>

          <Field label="Repeat the new password" htmlFor="confirmPassword">
            <input
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              required
              autoComplete="new-password"
              className={inputClassName}
            />
          </Field>
        </Card>

        <Button type="submit" disabled={pending}>
          {pending ? "Changing…" : "Change password"}
        </Button>
      </form>
    </section>
  );
}
