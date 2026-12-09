"use client";

import { useId, useRef, useState } from "react";

import { TextField } from "@/components/forms/fields";
import { RowButton, SettingRow } from "@/components/settings/setting-rows";
import { EditForm } from "@/components/settings/edit-form";
import {
  AccountDeletionFailed,
  deleteAccount,
  type DeletionProblem,
} from "@/lib/account/delete-account";

/** What the student types to confirm. Read the same way on the phone app. */
export const CONFIRM_WORD = "DELETE";

const PROBLEMS: Record<DeletionProblem, string> = {
  offline: "Couldn't reach Ambrace. Check your connection and try again.",
  "too-many": "Too many tries. Wait a minute, then try again.",
  server: "Your account couldn't be deleted just now. Please try again.",
};

/**
 * The way out for good, at the end of Account.
 *
 * The confirm form opens in the row, like every other setting, rather than in
 * a window stacked over Settings. Typing DELETE is the one confirm step: it
 * works the same with a keyboard, a screen reader or switch access, has no
 * timer, and is a real pause for a child who taps without reading.
 */
export function DeleteAccountRow({ teacher }: { teacher: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);

  return (
    <SettingRow
      label="Delete account"
      description="Deletes your account and everything in it, for good."
      action={
        <RowButton
          ref={opener}
          variant="destructive"
          onClick={() => setConfirming(true)}
        >
          Delete account
        </RowButton>
      }
      editor={
        confirming ? (
          <DeleteAccountForm
            teacher={teacher}
            onCancel={() => {
              setConfirming(false);
              requestAnimationFrame(() => opener.current?.focus());
            }}
          />
        ) : undefined
      }
    />
  );
}

/** What goes, said plainly. The same words as the phone app. */
function DeletionSummary({ id, teacher }: { id: string; teacher: boolean }) {
  return (
    <div id={id} className="flex flex-col gap-2 text-sm text-muted-foreground">
      <p>This deletes your Ambrace account and everything in it:</p>
      <ul className="flex list-disc flex-col gap-1 pl-5">
        <li>your profile</li>
        <li>your vivas and their reports</li>
        <li>your place in any groups you joined</li>
        <li>the copies of your reports your teachers can see</li>
        {teacher ? (
          <li>your groups and the vivas you set, for every student in them</li>
        ) : null}
      </ul>
      <p className="font-medium text-foreground">This can&apos;t be undone.</p>
      <p>
        If you sign in with Google again later, you&apos;ll start a new account
        from the beginning.
      </p>
    </div>
  );
}

function DeleteAccountForm({
  teacher,
  onCancel,
}: {
  teacher: boolean;
  onCancel: () => void;
}) {
  const summaryId = useId();
  const [typed, setTyped] = useState("");
  const [typedError, setTypedError] = useState<string>();
  const [problem, setProblem] = useState<DeletionProblem>();
  const [pending, setPending] = useState(false);

  async function submit() {
    if (typed.trim().toUpperCase() !== CONFIRM_WORD) {
      setTypedError(`Type ${CONFIRM_WORD} to confirm.`);
      return;
    }
    setTypedError(undefined);
    setProblem(undefined);
    setPending(true);
    try {
      await deleteAccount();
      // The page is on its way to sign-in; stay busy until it goes.
    } catch (error) {
      setProblem(
        error instanceof AccountDeletionFailed ? error.problem : "server",
      );
      setPending(false);
    }
  }

  return (
    <EditForm
      onSubmit={() => void submit()}
      onCancel={onCancel}
      pending={pending}
      error={problem ? PROBLEMS[problem] : undefined}
      saveLabel={problem ? "Try again" : "Delete my account"}
      pendingLabel="Deleting your account…"
      cancelLabel="Keep my account"
      destructive
    >
      <DeletionSummary id={summaryId} teacher={teacher} />
      <TextField
        aria-describedby={summaryId}
        label={`Type ${CONFIRM_WORD} to confirm`}
        name="confirm-delete"
        autoComplete="off"
        autoCapitalize="characters"
        autoCorrect="off"
        spellCheck={false}
        value={typed}
        // Read-only, not disabled: the cursor stays in the form, so Escape
        // cannot close Settings while the deletion runs.
        readOnly={pending}
        onChange={(event) => setTyped(event.target.value)}
        error={typedError}
      />
      <p role="status" className="sr-only">
        {pending ? "Deleting your account" : ""}
      </p>
    </EditForm>
  );
}
