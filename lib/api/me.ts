import type {
  Consent,
  Me,
  ProfileChange,
  ProfileUpdate,
} from "@/types/profile";

import api from "./axios";

export const ME_PATH = "/api/v1/me";

/**
 * Deleting runs several steps on the server, inside its 30-second limit. A
 * little longer here, so a slow success is not mistaken for a lost one.
 */
export const DELETE_ACCOUNT_TIMEOUT_MS = 35_000;

/** Who is signed in, and whether they still need to finish onboarding. */
export async function getMe(): Promise<Me> {
  const response = await api.get<Me>(ME_PATH);
  return response.data;
}

/** Creates the profile at onboarding, or replaces it when the student edits it. */
export async function saveProfile(profile: ProfileUpdate): Promise<Me> {
  const response = await api.put<Me>(ME_PATH, profile);
  return response.data;
}

/** Changes only the details sent, so an old copy of the profile is safe. */
export async function changeProfile(changes: ProfileChange): Promise<Me> {
  const response = await api.patch<Me>(ME_PATH, changes);
  return response.data;
}

/** Records the consent and nothing else, so an old copy of the profile is safe. */
export async function saveConsent(consent: Consent): Promise<Me> {
  const response = await api.post<Me>(`${ME_PATH}/consent`, consent);
  return response.data;
}

/**
 * Deletes the account and everything stored about it. The server also removes
 * the sign-in account, so the browser never calls Amplify's deleteUser (a
 * Google sign-in is not allowed to). Safe to repeat: a retry finishes the job.
 */
export async function deleteMe(): Promise<void> {
  await api.delete(ME_PATH, { timeout: DELETE_ACCOUNT_TIMEOUT_MS });
}
