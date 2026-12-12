import { fetchAuthSession } from "aws-amplify/auth";

import { httpStatus } from "@/lib/api/errors";
import { deleteMe } from "@/lib/api/me";
import { leaveAmbrace } from "@/lib/app/sign-out";
import { configureAuth } from "@/lib/auth/client";
import { rememberSignInNotice } from "@/lib/auth/handoff";

/** Why a deletion did not happen. The student is still signed in. */
export type DeletionProblem = "offline" | "too-many" | "server";

/** What to tell the student for each problem. Shared by Settings and the gate. */
export const DELETION_PROBLEM_MESSAGES: Record<DeletionProblem, string> = {
  offline: "Couldn't reach Ambrace. Check your connection and try again.",
  "too-many": "Too many tries. Wait a minute, then try again.",
  server: "Your account couldn't be deleted just now. Please try again.",
};

export class AccountDeletionFailed extends Error {
  constructor(readonly problem: DeletionProblem) {
    super(`Account deletion failed: ${problem}`);
    this.name = "AccountDeletionFailed";
  }
}

/** How a deletion ended when it did not fail. Either way the page is leaving. */
export type DeletionOutcome = "deleted" | "session-ended";

let running: Promise<DeletionOutcome> | null = null;

/**
 * Deletes the account, then signs out and goes to sign-in.
 *
 * `resuming` is for an account the server already marks deleted
 * (`ACCOUNT_DELETED`): a deletion that started here or on another device and
 * may have stopped part-way. The server finishes it on any valid token, so the
 * token is used for that before it is thrown away. It is not counted again.
 *
 * Only one deletion runs at a time: a second press gets the first one's
 * promise. It does not belong to any screen, so closing Settings or leaving
 * the page part-way cannot stop the clean-up after the server said yes.
 *
 * Nothing on this device changes until the server has answered 204. A
 * failure throws `AccountDeletionFailed` and leaves the student signed in, so
 * they can retry; the server finishes a half-done deletion on retry.
 */
export function deleteAccount({
  resuming = false,
}: { resuming?: boolean } = {}): Promise<DeletionOutcome> {
  // Forgotten once it ends, however it ends. Leaving reloads the page today,
  // but nothing should depend on that to let the next account delete itself.
  running ??= run(resuming).finally(() => {
    running = null;
  });
  return running;
}

async function run(resuming: boolean): Promise<DeletionOutcome> {
  try {
    await deleteWithFreshSession();
  } catch (error) {
    if (httpStatus(error) !== 401) {
      throw new AccountDeletionFailed(problemOf(httpStatus(error)));
    }
    // The session cannot be renewed: sign in again, then delete.
    rememberSignInNotice("session-ended");
    await leaveAmbrace({ event: null });
    return "session-ended";
  }
  rememberSignInNotice("account-deleted");
  await leaveAmbrace({ event: resuming ? null : "account_deleted" });
  return "deleted";
}

/**
 * A refused session is renewed once and the request sent again.
 *
 * DELETE /me takes any valid token, even one whose account is marked deleted,
 * so a 401 here means the token itself was refused (expired or revoked), and
 * only a renewed one can go further.
 */
async function deleteWithFreshSession(): Promise<void> {
  try {
    await deleteMe();
  } catch (error) {
    if (httpStatus(error) !== 401 || !(await renewSession())) throw error;
    await deleteMe();
  }
}

async function renewSession(): Promise<boolean> {
  try {
    configureAuth();
    const session = await fetchAuthSession({ forceRefresh: true });
    return Boolean(session.tokens?.accessToken);
  } catch {
    return false;
  }
}

function problemOf(status: number | undefined): DeletionProblem {
  // No answer at all: offline, or the request timed out.
  if (status === undefined) return "offline";
  if (status === 429) return "too-many";
  return "server";
}
