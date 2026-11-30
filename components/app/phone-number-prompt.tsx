"use client";

import { useState, type FormEvent } from "react";

import { FormMessage, SubmitButton } from "@/components/forms/fields";
import { PhoneField } from "@/components/forms/phone-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { leaveAmbrace } from "@/lib/app/sign-out";
import { useMe, useSaveProfile } from "@/lib/hooks/use-me";
import {
  draftFromProfile,
  toProfileUpdate,
  validateRequired,
} from "@/lib/onboarding/profile-form";
import type { Profile } from "@/types/profile";

/**
 * Asks an account created before phone numbers were required for one. It
 * lives in the app's frame, so it never shows during onboarding or a viva,
 * and it cannot be closed: signing out is the way to leave without answering.
 */
export function PhoneNumberPrompt() {
  const { data: me } = useMe();
  const profile = me?.profile;
  const missing = profile != null && !profile.phone_number;

  return (
    <Dialog open={missing}>
      <DialogContent
        aria-describedby={undefined}
        // The cursor starts in the number, not on the country code before it.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement)
            .querySelector<HTMLInputElement>('input[name="phone"]')
            ?.focus();
        }}
        onEscapeKeyDown={(event) => event.preventDefault()}
        onInteractOutside={(event) => event.preventDefault()}
      >
        {missing ? <PhoneNumberForm profile={profile} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PhoneNumberForm({ profile }: { profile: Profile }) {
  const save = useSaveProfile();
  const [draft, setDraft] = useState(() => draftFromProfile(profile));
  const [error, setError] = useState<string>();
  const [formError, setFormError] = useState<string>();

  async function submit(event: FormEvent) {
    event.preventDefault();
    const problem = validateRequired(draft).phoneNumber;
    setError(problem);
    if (problem) return;
    try {
      // The rest of the profile goes back as it was saved, with the number
      // added. The saved profile has a number, which closes this window.
      await save.mutateAsync(toProfileUpdate(draft, { includeOptional: true }));
    } catch {
      setFormError(
        "We couldn't save that. Check your connection and try again.",
      );
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <DialogTitle>Enter your WhatsApp / phone number</DialogTitle>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <PhoneField
        label="Phone number"
        country={draft.phoneCountry}
        number={draft.phoneNumber}
        onChange={(changes) => {
          setDraft({ ...draft, ...changes });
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
          Save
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
