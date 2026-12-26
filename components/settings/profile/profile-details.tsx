"use client";

import { useRef, useState, type ComponentType } from "react";
import { toast } from "sonner";

import { SubjectPicker } from "@/components/app/subject-picker";
import { ChoiceChips } from "@/components/forms/choice-chips";
import { TextAreaField, TextField } from "@/components/forms/fields";
import { PhoneField } from "@/components/forms/phone-field";
import { EditForm } from "@/components/settings/edit-form";
import {
  RowButton,
  SettingRow,
  SettingsGroup,
  SettingValue,
} from "@/components/settings/setting-rows";
import { PRIVATE_CLASS } from "@/lib/analytics/privacy";
import { isSignedOutError, refusalReason } from "@/lib/api/errors";
import { useChangeProfile, useMe, useSaveProfile } from "@/lib/hooks/use-me";
import {
  NAME_MAX_LENGTH,
  formatPhone,
  SCHOOL_ADDRESS_MAX_LENGTH,
  SCHOOL_NAME_MAX_LENGTH,
  draftFromProfile,
  toE164,
  toProfileUpdate,
  validateOptional,
  validateRequired,
  type ProfileDraft,
  type ProfileErrors,
} from "@/lib/onboarding/profile-form";
import {
  ACCOUNT_TYPES,
  ACCOUNT_TYPE_LABELS,
  BOARDS,
  BOARD_LABELS,
  CLASS_LEVELS,
  DEFAULT_LANGUAGE,
  LANGUAGES,
  LANGUAGE_LABELS,
  type Profile,
  type ProfileChange,
  type ProfileUpdate,
} from "@/types/profile";

/** What an editor is given: the profile being edited, and how to change it. */
type EditorProps = {
  draft: ProfileDraft;
  update: (changes: Partial<ProfileDraft>) => void;
  error?: string;
};

/** One detail of the profile: how its row reads, and how it is edited. */
type Detail = {
  key: keyof ProfileDraft;
  /** A teacher's classes belong to their groups, not to them. */
  studentsOnly?: boolean;
  /** Another field this editor also fills in, whose problems it shows. */
  alsoChecks?: keyof ProfileErrors;
  label: string;
  description?: string;
  /** The saved value as the row shows it, or null when there is none. */
  shown: (profile: Profile) => string | null;
  /** Said in place of the description while it is being changed. */
  whileEditing?: string;
  Editor: ComponentType<EditorProps>;
};

const CLASS_OPTIONS = CLASS_LEVELS.map((level) => ({
  value: level,
  label: String(level),
}));
const BOARD_OPTIONS = BOARDS.map((board) => ({
  value: board,
  label: BOARD_LABELS[board],
}));
const LANGUAGE_OPTIONS = LANGUAGES.map((language) => ({
  value: language.id,
  label: language.label,
}));

/**
 * The details, in the order onboarding asked for them. To let a student edit
 * something new about themselves, add it here.
 */
const ACCOUNT_TYPE_OPTIONS = ACCOUNT_TYPES.map((type) => ({
  value: type,
  label: ACCOUNT_TYPE_LABELS[type],
}));

const DETAILS: Detail[] = [
  {
    key: "accountType",
    alsoChecks: "classLevel",
    label: "Account type",
    description: "Decides whether you take vivas or set them for others.",
    shown: (profile) => ACCOUNT_TYPE_LABELS[profile.account_type],
    whileEditing:
      "Switching between student and teacher needs your groups left or deleted first.",
    Editor: ({ draft, update, error }) => (
      <div className="flex flex-col gap-6">
        <ChoiceChips
          legend="Account type"
          options={ACCOUNT_TYPE_OPTIONS}
          value={draft.accountType}
          // There is always a type: pressing the chosen one keeps it.
          onChange={(accountType) => accountType && update({ accountType })}
          columns="grid-cols-2"
        />
        {/* A student needs a class; it is asked here when switching to one. */}
        {draft.accountType === "student" ? (
          <ChoiceChips
            legend="Your class"
            options={CLASS_OPTIONS}
            value={draft.classLevel}
            onChange={(classLevel) => update({ classLevel })}
            error={error}
            columns="grid-cols-4"
          />
        ) : null}
      </div>
    ),
  },
  {
    key: "name",
    label: "Name",
    description: "Your examiner greets you by this name.",
    shown: (profile) => profile.name,
    whileEditing: "Your examiner will greet you by this name.",
    Editor: ({ draft, update, error }) => (
      <TextField
        label="Name"
        name="name"
        autoComplete="name"
        autoCapitalize="words"
        maxLength={NAME_MAX_LENGTH}
        value={draft.name}
        onChange={(event) => update({ name: event.target.value })}
        error={error}
      />
    ),
  },
  {
    key: "phoneNumber",
    label: "WhatsApp / phone number",
    shown: (profile) =>
      profile.phone_number ? formatPhone(profile.phone_number) : null,
    Editor: ({ draft, update, error }) => (
      <PhoneField
        country={draft.phoneCountry}
        number={draft.phoneNumber}
        onChange={update}
        error={error}
      />
    ),
  },
  {
    key: "classLevel",
    studentsOnly: true,
    label: "Class",
    description: "Decides the subjects and chapters you can choose for a viva.",
    shown: (profile) => `Class ${profile.class_level}`,
    whileEditing:
      "Your next viva will offer this class's subjects. Past reports stay as they are.",
    Editor: ({ draft, update, error }) => (
      <ChoiceChips
        legend="Class"
        options={CLASS_OPTIONS}
        value={draft.classLevel}
        // A class cannot be cleared, only swapped for another.
        onChange={(classLevel) => update({ classLevel })}
        error={error}
        columns="grid-cols-4"
      />
    ),
  },
  {
    key: "subjectIds",
    studentsOnly: true,
    label: "My subjects",
    description:
      "Home offers only these. With none chosen, it offers them all.",
    shown: (profile) =>
      profile.subject_ids?.length
        ? `${profile.subject_ids.length} chosen`
        : null,
    whileEditing: "Untick everything to see every subject of your class again.",
    Editor: SubjectsEditor,
  },
  {
    key: "preferredLanguage",
    studentsOnly: true,
    label: "Language",
    description: "Your examiner talks with you in this language.",
    shown: (profile) =>
      LANGUAGE_LABELS[profile.preferred_language ?? DEFAULT_LANGUAGE],
    whileEditing:
      "Your next viva will be in this language. You can still mix Hindi and English while you answer.",
    Editor: ({ draft, update }) => (
      <ChoiceChips
        legend="Language"
        options={LANGUAGE_OPTIONS}
        value={draft.preferredLanguage}
        // There is always a language: pressing the chosen one keeps it.
        onChange={(preferredLanguage) =>
          preferredLanguage && update({ preferredLanguage })
        }
        columns="grid-cols-3"
      />
    ),
  },
  {
    key: "board",
    label: "Board",
    description: "The board your school follows.",
    shown: (profile) => (profile.board ? BOARD_LABELS[profile.board] : null),
    whileEditing: "Press your board again to clear it.",
    Editor: ({ draft, update }) => (
      <ChoiceChips
        legend="Board"
        options={BOARD_OPTIONS}
        value={draft.board}
        onChange={(board) => update({ board })}
        columns="grid-cols-2"
        optional
      />
    ),
  },
  {
    key: "schoolName",
    label: "School",
    description: "The school you study at.",
    shown: (profile) => profile.school_name,
    whileEditing: "Leave it empty to remove it.",
    Editor: ({ draft, update, error }) => (
      <TextField
        label="School name"
        name="school-name"
        autoComplete="organization"
        maxLength={SCHOOL_NAME_MAX_LENGTH}
        value={draft.schoolName}
        onChange={(event) => update({ schoolName: event.target.value })}
        error={error}
        optional
      />
    ),
  },
  {
    key: "schoolAddress",
    label: "School address",
    description: "Where your school is.",
    shown: (profile) => profile.school_address,
    whileEditing: "Leave it empty to remove it.",
    Editor: ({ draft, update, error }) => (
      <TextAreaField
        label="School address"
        name="school-address"
        autoComplete="street-address"
        maxLength={SCHOOL_ADDRESS_MAX_LENGTH}
        value={draft.schoolAddress}
        onChange={(event) => update({ schoolAddress: event.target.value })}
        error={error}
        optional
      />
    ),
  },
];

/** The subjects of the student's saved class, as their profile brought them. */
function SubjectsEditor({ draft, update }: EditorProps) {
  const subjects = useMe().data?.curriculum?.subjects ?? [];
  return (
    <SubjectPicker
      subjects={subjects}
      value={draft.subjectIds}
      onChange={(subjectIds) => update({ subjectIds })}
    />
  );
}

/**
 * What the student told us about themselves, one row each.
 *
 * Each row is changed on its own, in place, and saved the moment Save is
 * pressed. A long form with one Save at the bottom would make a student who
 * only wants to fix their name scroll past everything else, and wonder what
 * else they had changed. Only one row is open at a time.
 */
export function ProfileDetails({ profile }: { profile: Profile }) {
  const [editing, setEditing] = useState<Detail["key"] | null>(null);
  const group = useRef<HTMLDivElement>(null);

  function finish(key: Detail["key"]) {
    setEditing(null);
    // The cursor goes back to where the student pressed, not to the top.
    requestAnimationFrame(() =>
      group.current
        ?.querySelector<HTMLElement>(`[data-detail="${key}"]`)
        ?.focus(),
    );
  }

  return (
    <div ref={group}>
      <SettingsGroup title="Details">
        {DETAILS.filter(
          (detail) =>
            !detail.studentsOnly || profile.account_type === "student",
        ).map((detail) => {
          const shown = detail.shown(profile);
          const verb = shown ? "Edit" : "Add";
          const open = editing === detail.key;
          return (
            <SettingRow
              key={detail.key}
              label={detail.label}
              description={open ? detail.whileEditing : detail.description}
              value={
                // Name and school say who the student is.
                <span className={PRIVATE_CLASS}>
                  <SettingValue>{shown}</SettingValue>
                </span>
              }
              action={
                <RowButton
                  data-detail={detail.key}
                  aria-label={`${verb} ${detail.label.toLowerCase()}`}
                  onClick={() => setEditing(detail.key)}
                >
                  {verb}
                </RowButton>
              }
              editor={
                open ? (
                  <DetailEditor
                    detail={detail}
                    profile={profile}
                    onDone={() => finish(detail.key)}
                  />
                ) : undefined
              }
            />
          );
        })}
      </SettingsGroup>
    </div>
  );
}

/**
 * Edits one detail. The server stores the profile as a whole, so the rest of
 * it is sent back exactly as it was saved, with this one thing changed.
 */
function DetailEditor({
  detail,
  profile,
  onDone,
}: {
  detail: Detail;
  profile: Profile;
  onDone: () => void;
}) {
  const save = useSaveProfile();
  const change = useChangeProfile();
  const { data: me } = useMe();
  const [saved, setSaved] = useState(() => draftFromProfile(profile));
  const [draft, setDraft] = useState(saved);
  const [fieldError, setFieldError] = useState<string>();
  const [formError, setFormError] = useState<string>();

  // Ticks belong to the class they were made for. If it changes on another
  // device, start again from what is saved for the new one.
  if (detail.key === "subjectIds" && saved.classLevel !== profile.class_level) {
    const fresh = draftFromProfile(profile);
    setSaved(fresh);
    setDraft(fresh);
  }

  async function submit() {
    const problems: ProfileErrors = {
      ...validateRequired(draft),
      ...validateOptional(draft),
    };
    const problem =
      problems[detail.key as keyof ProfileErrors] ??
      (detail.alsoChecks ? problems[detail.alsoChecks] : undefined);
    setFieldError(problem);
    setFormError(undefined);
    if (problem) return;

    const offered = me?.curriculum?.subjects.map(({ id }) => id) ?? [];
    const changes = changesFor(draft, detail, offered);
    const unchanged = changes
      ? JSON.stringify(changes) ===
        JSON.stringify(changesFor(saved, detail, offered))
      : JSON.stringify(wholeProfile(draft)) ===
        JSON.stringify(wholeProfile(saved));
    // Nothing to send; Save still does what was asked and closes the row.
    if (unchanged) return onDone();

    try {
      await (changes
        ? change.mutateAsync(changes)
        : save.mutateAsync(wholeProfile(draft)));
      toast(`${detail.label} updated.`);
      onDone();
    } catch (error) {
      setFormError(
        isSignedOutError(error)
          ? "Your session has ended. Refresh the page to sign in again."
          : (refusalReason(error) ??
              "We couldn't save that. Check your connection and try again."),
      );
    }
  }

  return (
    <EditForm
      onSubmit={() => void submit()}
      onCancel={onDone}
      pending={save.isPending || change.isPending}
      error={formError}
    >
      <detail.Editor
        draft={draft}
        update={(changes) => {
          setDraft((current) => ({ ...current, ...changes }));
          setFieldError(undefined);
        }}
        error={fieldError}
      />
    </EditForm>
  );
}

/** What a row sends when its detail is saved on its own; the others return null. */
function changesFor(
  draft: ProfileDraft,
  detail: Detail,
  offered: readonly string[],
): ProfileChange | null {
  switch (detail.key) {
    case "phoneNumber":
      // Empty only for an account that has none yet; Save has checked the rest.
      return {
        phone_number: toE164(draft.phoneNumber, draft.phoneCountry) ?? "",
      };
    case "preferredLanguage":
      return { preferred_language: draft.preferredLanguage };
    case "subjectIds":
      if (draft.classLevel === null) return null;
      // Without a saved one the class no longer has: it is not on show.
      return {
        subject_ids: draft.subjectIds.filter((id) => offered.includes(id)),
        expected_class_level: draft.classLevel,
      };
    default:
      return null;
  }
}

/**
 * What every other row sends. The language and the subjects have rows of
 * their own, so they are left out: the server keeps the saved ones, and clears
 * the subjects when the class changes.
 */
function wholeProfile(draft: ProfileDraft): ProfileUpdate {
  const request = toProfileUpdate(draft, { includeOptional: true });
  delete request.preferred_language;
  return request;
}
