"use client";

import { useState } from "react";

import { SubjectPicker } from "@/components/app/subject-picker";
import { FormMessage } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { useMe, useSaveProfile } from "@/lib/hooks/use-me";
import { useSettingsSection } from "@/lib/hooks/use-settings-window";
import {
  draftFromProfile,
  toProfileUpdate,
} from "@/lib/onboarding/profile-form";
import { owesConsent } from "@/types/profile";

/** Set once this browser has asked, whatever the answer was. */
export const SUBJECTS_ASKED_KEY = "ambrace:subjects-asked";

function alreadyAsked(): boolean {
  try {
    return localStorage.getItem(SUBJECTS_ASKED_KEY) !== null;
  } catch {
    // Storage is blocked: asking on every visit would be worse than never.
    return true;
  }
}

/** Called wherever the question has been put, so it is put only once. */
export function rememberSubjectsAsked() {
  try {
    localStorage.setItem(SUBJECTS_ASKED_KEY, "1");
  } catch {
    // Nothing to do: it will simply not be asked again this visit.
  }
}

/**
 * Asks a student, once per browser, which subjects they study, so home offers
 * five or six subjects instead of every subject of the class. A new student is
 * asked during onboarding instead, so this is for those who joined before the
 * question existed. It is optional:
 * Skip keeps every subject on offer, and the list can be set or changed later
 * in Settings. It waits until the phone number and consent have been given, and while
 * Settings is open, so two windows never arrive on top of each other.
 */
export function SubjectsPrompt() {
  const { data: me } = useMe();
  const save = useSaveProfile();
  const [answered, setAnswered] = useState(false);
  const [chosen, setChosen] = useState<string[]>([]);
  const [failed, setFailed] = useState(false);
  const settingsOpen = useSettingsSection() !== null;

  const profile = me?.profile;
  const subjects = me?.curriculum?.subjects ?? [];
  const wanted =
    !answered &&
    !settingsOpen &&
    profile?.account_type === "student" &&
    Boolean(profile.phone_number) &&
    !owesConsent(profile) &&
    !profile.subject_ids?.length &&
    subjects.length > 0 &&
    !alreadyAsked();
  if (!wanted || !profile) return null;

  function close() {
    rememberSubjectsAsked();
    setAnswered(true);
  }

  async function submit() {
    setFailed(false);
    try {
      const request = toProfileUpdate(draftFromProfile(profile!), {
        includeOptional: true,
      });
      // The language can be changed on the phone while this page is open, so
      // it is left out and the server keeps the saved one (as in Settings).
      delete request.preferred_language;
      await save.mutateAsync({ ...request, subject_ids: chosen });
      close();
    } catch {
      setFailed(true);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && close()}>
      {/* Classes 11 and 12 offer many subjects: on a short phone the window
          scrolls rather than run off the screen. */}
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <DialogTitle>Choose your subjects</DialogTitle>
            <DialogDescription>
              Tick the subjects you study in Class {profile.class_level}, and
              home will show only those. You can change them in Settings.
            </DialogDescription>
          </div>
          {failed ? (
            <FormMessage tone="error">
              We couldn&apos;t save that. Check your connection and try again.
            </FormMessage>
          ) : null}
          <SubjectPicker
            subjects={subjects}
            value={chosen}
            onChange={setChosen}
          />
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="ember"
              size="touch"
              disabled={!chosen.length || save.isPending}
              aria-busy={save.isPending}
              onClick={() => void submit()}
            >
              {save.isPending ? "Saving…" : "Save"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="touch"
              className="w-full text-muted-foreground"
              disabled={save.isPending}
              onClick={close}
            >
              Skip, show every subject
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
