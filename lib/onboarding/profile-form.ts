import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/mobile";

import {
  BOARDS,
  DEFAULT_LANGUAGE,
  MAX_CLASS_LEVEL,
  MIN_CLASS_LEVEL,
  isEducator,
  type AccountType,
  type Board,
  type Profile,
  type ProfileUpdate,
  type VivaLanguage,
} from "@/types/profile";

/**
 * The rules a profile must meet, at onboarding and whenever it is edited in
 * Settings. They are checked in the browser so a student hears about a problem
 * next to the field, before anything is sent. The backend applies the same
 * rules again and has the final say.
 */

export const NAME_MAX_LENGTH = 100;
export const SCHOOL_NAME_MAX_LENGTH = 150;
export const SCHOOL_ADDRESS_MAX_LENGTH = 300;
export const PHONE_MAX_LENGTH = 32;

export const DEFAULT_PHONE_COUNTRY: CountryCode = "IN";

/**
 * The number typed for the chosen country, in E.164 (+919876543210), or null
 * if it is not a valid mobile number there. The backend checks it again.
 */
export function toE164(number: string, country: CountryCode): string | null {
  const parsed = parsePhoneNumberFromString(number, country);
  return parsed?.isValid() ? parsed.number : null;
}

/** A saved number as people write it: +91 98765 43210. */
export function formatPhone(e164: string): string {
  return parsePhoneNumberFromString(e164)?.formatInternational() ?? e164;
}

export type ProfileDraft = {
  accountType: AccountType;
  name: string;
  phoneCountry: CountryCode;
  /** The number without the country code. */
  phoneNumber: string;
  classLevel: number | null;
  preferredLanguage: VivaLanguage;
  /** The subjects a student studies; only the row that edits them sends them. */
  subjectIds: string[];
  board: Board | null;
  schoolName: string;
  schoolAddress: string;
};

export const EMPTY_DRAFT: ProfileDraft = {
  accountType: "student",
  name: "",
  phoneCountry: DEFAULT_PHONE_COUNTRY,
  phoneNumber: "",
  classLevel: null,
  preferredLanguage: DEFAULT_LANGUAGE,
  subjectIds: [],
  board: null,
  schoolName: "",
  schoolAddress: "",
};

/** A saved number split into its country and the rest, for editing. */
function phoneDraft(e164: string | null) {
  const parsed = e164 ? parsePhoneNumberFromString(e164) : undefined;
  return {
    phoneCountry: parsed?.country ?? DEFAULT_PHONE_COUNTRY,
    phoneNumber: parsed?.nationalNumber ?? "",
  };
}

/** A saved profile, laid out the way the forms hold it while it is edited. */
export function draftFromProfile(profile: Profile): ProfileDraft {
  return {
    accountType: profile.account_type,
    name: profile.name,
    ...phoneDraft(profile.phone_number),
    classLevel: profile.class_level,
    preferredLanguage: profile.preferred_language ?? DEFAULT_LANGUAGE,
    subjectIds: profile.subject_ids ?? [],
    board: profile.board,
    schoolName: profile.school_name ?? "",
    schoolAddress: profile.school_address ?? "",
  };
}

export type ProfileErrors = Partial<
  Record<
    "name" | "phoneNumber" | "classLevel" | "schoolName" | "schoolAddress",
    string
  >
>;

// Control characters, plus the characters that reorder text on screen. The
// joiners that Indian scripts rely on are format characters and stay allowed.
const UNSAFE = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/;
const UNSAFE_EXCEPT_NEWLINE = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f‪-‮⁦-⁩]/;

export function validateRequired(draft: ProfileDraft): ProfileErrors {
  const errors: ProfileErrors = {};
  const name = draft.name.trim();

  if (!name) {
    errors.name = "Tell us what to call you.";
  } else if (name.length > NAME_MAX_LENGTH) {
    errors.name = `Keep your name under ${NAME_MAX_LENGTH} characters.`;
  } else if (UNSAFE.test(name)) {
    errors.name =
      "Your name has a character we can't use. Try typing it again.";
  }

  if (!draft.phoneNumber.trim()) {
    errors.phoneNumber = "Enter your WhatsApp / phone number.";
  } else if (!toE164(draft.phoneNumber, draft.phoneCountry)) {
    errors.phoneNumber = "Enter a valid mobile number.";
  }

  // A teacher's classes belong to their groups.
  if (isEducator(draft.accountType)) return errors;

  if (draft.classLevel === null) {
    errors.classLevel = "Pick your class.";
  } else if (
    !Number.isInteger(draft.classLevel) ||
    draft.classLevel < MIN_CLASS_LEVEL ||
    draft.classLevel > MAX_CLASS_LEVEL
  ) {
    errors.classLevel = `Pick a class from ${MIN_CLASS_LEVEL} to ${MAX_CLASS_LEVEL}.`;
  }

  return errors;
}

export function validateOptional(draft: ProfileDraft): ProfileErrors {
  const errors: ProfileErrors = {};
  const schoolName = draft.schoolName.trim();
  const schoolAddress = draft.schoolAddress.trim();

  if (schoolName.length > SCHOOL_NAME_MAX_LENGTH) {
    errors.schoolName = `Keep the school name under ${SCHOOL_NAME_MAX_LENGTH} characters.`;
  } else if (UNSAFE.test(schoolName)) {
    errors.schoolName =
      "The school name has a character we can't use. Try typing it again.";
  }

  if (schoolAddress.length > SCHOOL_ADDRESS_MAX_LENGTH) {
    errors.schoolAddress = `Keep the address under ${SCHOOL_ADDRESS_MAX_LENGTH} characters.`;
  } else if (UNSAFE_EXCEPT_NEWLINE.test(schoolAddress)) {
    errors.schoolAddress =
      "The address has a character we can't use. Try typing it again.";
  }

  return errors;
}

export function hasErrors(errors: ProfileErrors): boolean {
  return Object.keys(errors).length > 0;
}

function blankToNull(value: string): string | null {
  return value.trim() || null;
}

/** The fields every save must carry for this kind of account. */
function requiredFields(draft: ProfileDraft): ProfileUpdate {
  const name = draft.name.trim();
  const phone_number = toE164(draft.phoneNumber, draft.phoneCountry);
  if (phone_number === null) {
    throw new Error("A valid phone number is required before saving.");
  }
  if (isEducator(draft.accountType)) {
    return { name, phone_number, account_type: draft.accountType };
  }
  if (draft.classLevel === null) {
    throw new Error("A class is required before the profile can be saved.");
  }
  return {
    name,
    phone_number,
    account_type: "student",
    class_level: draft.classLevel,
    preferred_language: draft.preferredLanguage,
  };
}

/**
 * The request body for a draft that has passed validation.
 *
 * `includeOptional` is false after the first step, so the required fields are
 * saved at once and survive even if the person closes the tab on step two.
 */
export function toProfileUpdate(
  draft: ProfileDraft,
  { includeOptional }: { includeOptional: boolean },
): ProfileUpdate {
  const required = requiredFields(draft);
  if (!includeOptional) return required;

  return {
    ...required,
    board: draft.board && BOARDS.includes(draft.board) ? draft.board : null,
    school_name: blankToNull(draft.schoolName),
    school_address: blankToNull(draft.schoolAddress),
  };
}

/** A first guess at the name from the sign-in account, so nobody retypes it. */
export function suggestedName(
  attributes: { name?: string; given_name?: string } | undefined,
): string {
  const candidate = (attributes?.name ?? attributes?.given_name ?? "").trim();
  if (!candidate || candidate.includes("@") || UNSAFE.test(candidate))
    return "";
  return candidate.slice(0, NAME_MAX_LENGTH);
}
