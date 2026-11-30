"use client";

import { useState, type FormEvent } from "react";

import {
  FormMessage,
  SubmitButton,
  TextField,
} from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { leaveAmbrace } from "@/lib/app/sign-out";
import { useMe, useSaveProfile } from "@/lib/hooks/use-me";
import {
  PHONE_MAX_LENGTH,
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
      <div className="flex flex-col gap-1.5">
        <DialogTitle>Add your WhatsApp number</DialogTitle>
        <DialogDescription>
          Every Ambrace account now needs a mobile number. Only you can see it;
          teachers and parents never do.
        </DialogDescription>
      </div>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <TextField
        label="WhatsApp number"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="98765 43210"
        maxLength={PHONE_MAX_LENGTH}
        value={draft.phoneNumber}
        onChange={(event) => {
          setDraft({ ...draft, phoneNumber: event.target.value });
          setError(undefined);
        }}
        error={error}
        hint="Outside India? Start with your country code."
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
