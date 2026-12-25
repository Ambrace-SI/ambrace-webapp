"use client";

import { useState, type SubmitEvent } from "react";

import {
  CONSENT_MISSING,
  ConsentField,
} from "@/components/forms/consent-field";
import { FormMessage, SubmitButton } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { leaveAmbrace } from "@/lib/app/sign-out";
import { useMe, useSaveConsent } from "@/lib/hooks/use-me";
import {
  CONSENT_VERSION,
  owesConsent,
  type AccountType,
} from "@/types/profile";

/**
 * Asks an account from before the consent box existed, or one that has just
 * switched between student and teacher, to tick it once. Like the phone number
 * prompt, which goes first, it cannot be closed: signing out is the way to
 * leave without answering.
 */
export function ConsentPrompt() {
  const { data: me } = useMe();
  const profile = me?.profile;
  const wanted =
    profile != null && Boolean(profile.phone_number) && owesConsent(profile);

  return (
    <Dialog open={wanted}>
      <DialogContent
        aria-describedby={undefined}
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        {wanted ? (
          // A new account type is a new sentence: it starts unticked.
          <ConsentForm
            key={profile.account_type}
            accountType={profile.account_type}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ConsentForm({ accountType }: { accountType: AccountType }) {
  const save = useSaveConsent();
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<string>();

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!checked) return setError(CONSENT_MISSING);
    save.mutate({
      account_type: accountType,
      consent_version: CONSENT_VERSION,
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <DialogTitle>Before you carry on</DialogTitle>
      {save.isError ? (
        <FormMessage tone="error">
          We couldn&apos;t save that. Check your connection and try again.
        </FormMessage>
      ) : null}
      <ConsentField
        accountType={accountType}
        checked={checked}
        onChange={(next) => {
          setChecked(next);
          setError(undefined);
        }}
        error={error}
      />
      <div className="flex flex-col gap-2">
        <SubmitButton
          variant="ember"
          pending={save.isPending}
          pendingLabel="Saving…"
        >
          Continue
        </SubmitButton>
        <Button
          type="button"
          variant="ghost"
          size="touch"
          className="w-full text-muted-foreground"
          disabled={save.isPending}
          onClick={() => void leaveAmbrace()}
        >
          Sign out
        </Button>
      </div>
    </form>
  );
}
