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
import { refusalReason } from "@/lib/api/errors";
import { useChangeProfile, useMe } from "@/lib/hooks/use-me";
import { useSettingsSection } from "@/lib/hooks/use-settings-window";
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
  const save = useChangeProfile();
  const [answered, setAnswered] = useState(false);
  const [choice, setChoice] = useState<{ classLevel: number; ids: string[] }>();
  const [error, setError] = useState<string>();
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
  const classLevel = profile?.class_level;
  if (!wanted || !classLevel) return null;
  // Ticks belong to the class they were made for. If it changes on another
  // device they are dropped, never sent as a choice for the new one.
  const ticked = choice?.classLevel === classLevel ? choice.ids : [];

  function close() {
    rememberSubjectsAsked();
    setAnswered(true);
  }

  async function submit(expected_class_level: number) {
    setError(undefined);
    try {
      await save.mutateAsync({ subject_ids: ticked, expected_class_level });
      close();
    } catch (failure) {
      setError(
        refusalReason(failure) ??
          "We couldn't save that. Check your connection and try again.",
      );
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
          {error ? <FormMessage tone="error">{error}</FormMessage> : null}
          <SubjectPicker
            subjects={subjects}
            value={ticked}
            onChange={(ids) => setChoice({ classLevel, ids })}
          />
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="ember"
              size="touch"
              disabled={!ticked.length || save.isPending}
              aria-busy={save.isPending}
              onClick={() => void submit(classLevel)}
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
