"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useState } from "react";

import { getVivaSession, requestFeedback } from "@/lib/api/axios";
import { httpStatus } from "@/lib/api/errors";
import type { VivaSession } from "@/types/viva";

const sessionKey = (sessionId: string) => ["viva-session", sessionId] as const;

/** One viva, with its feedback once it is written. */
export function useVivaResult(sessionId: string) {
  return useQuery({
    queryKey: sessionKey(sessionId),
    queryFn: () => getVivaSession(sessionId),
    // Feedback never changes once it is written; until then, ask again.
    staleTime: (query) => (query.state.data?.feedback ? Infinity : 0),
  });
}

/**
 * - `idle`: nothing to prepare (written already, or not a concluded viva).
 * - `preparing`: asking the server to write the feedback.
 * - `failed`: the server could not write it this time; the conversation is
 *   saved, so `retry` asks again.
 * - `unavailable`: the viva has no transcript to write from.
 */
export type FeedbackPreparation =
  "idle" | "preparing" | "failed" | "unavailable";

// The report is written in the background and "pending" means it is queued or
// being written. A report takes 15 to 35 seconds, so the first wait is longer.
export const FIRST_WAIT_MS = 10_000;
export const PENDING_WAIT_MS = 5_000;
// After a 429: this route is asked too often, so ask less often.
export const BUSY_WAIT_MS = 10_000;
// How long we keep asking, on the clock, answers included. Longer than the
// server's longest run (a 130 s lease), so a run that was being written when we
// first asked has ended by now. Then the student is offered "try again", which
// picks up whatever run is under way.
export const MAX_WAIT_MS = 150_000;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Ask the server for this viva's feedback until it is written.
 *
 * "pending" is asked again, because the feedback is being written. So is a
 * 429, more slowly. Any other failure (503, or no answer at all) is final for
 * this round: the server has already tried, so the student sees it at once,
 * with a button to try again, instead of a spinner while we retry. A 409 means
 * there is nothing to write from.
 */
export async function prepareFeedback(
  sessionId: string,
  options: {
    request?: typeof requestFeedback;
    sleep?: (ms: number) => Promise<unknown>;
    now?: () => number;
    isCancelled?: () => boolean;
  } = {},
): Promise<
  | { outcome: "ready"; session: Partial<VivaSession> }
  | { outcome: "failed" | "unavailable" | "cancelled"; attempts: number }
> {
  const request = options.request ?? requestFeedback;
  const sleep = options.sleep ?? wait;
  const now = options.now ?? Date.now;
  const cancelled = options.isCancelled ?? (() => false);

  // A time on the clock, not a sum of our own waits: a slow answer must not
  // stretch how long the student watches the spinner.
  const deadline = now() + MAX_WAIT_MS;
  // Requests made, and whether the server has yet said "pending" (a 429 first
  // does not use up the longer first wait).
  let attempts = 0;
  let pendingSeen = false;
  for (;;) {
    if (cancelled()) return { outcome: "cancelled", attempts };
    attempts += 1;
    let pause: number;
    try {
      const response = await request(sessionId);
      if (response.status === "ready" && response.feedback) {
        return { outcome: "ready", session: { feedback: response.feedback } };
      }
      pause = pendingSeen ? PENDING_WAIT_MS : FIRST_WAIT_MS;
      pendingSeen = true;
    } catch (error) {
      const status = httpStatus(error);
      // Only "asked too often" is worth asking again; see the note above.
      if (status !== 429) {
        const outcome = status === 409 ? "unavailable" : "failed";
        return { outcome, attempts };
      }
      pause = BUSY_WAIT_MS;
    }
    // Still not written at the deadline: stop, and offer "try again".
    const left = deadline - now();
    if (left <= 0) return { outcome: "failed", attempts };
    // The last wait is cut short, so one last ask lands at the deadline.
    await sleep(Math.min(pause, left));
  }
}

/**
 * The viva and its feedback, preparing the feedback when the viva is
 * concluded but the feedback is not written yet.
 */
export function useVivaFeedback(
  sessionId: string,
  onFailed?: (attempts: number) => void,
) {
  const queryClient = useQueryClient();
  const result = useVivaResult(sessionId);
  const session = result.data;
  const needsFeedback = session?.status === "completed" && !session.feedback;
  const [preparation, setPreparation] = useState<FeedbackPreparation>("idle");
  // Bumped by `retry` to start a fresh round of attempts.
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (!needsFeedback) return;
    let cancelled = false;
    void prepareFeedback(sessionId, { isCancelled: () => cancelled }).then(
      (outcome) => {
        if (cancelled) return;
        if (outcome.outcome === "ready") {
          queryClient.setQueryData<VivaSession>(sessionKey(sessionId), (old) =>
            old ? { ...old, ...outcome.session } : old,
          );
          setPreparation("idle");
        } else if (outcome.outcome === "unavailable") {
          setPreparation("unavailable");
        } else if (outcome.outcome === "failed") {
          setPreparation("failed");
          onFailed?.(outcome.attempts);
        }
      },
    );
    return () => {
      cancelled = true;
    };
    // `onFailed` is a reporter; a new one must not restart the attempts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsFeedback, sessionId, round, queryClient]);

  const retry = useCallback(() => {
    setPreparation("preparing");
    setRound((value) => value + 1);
  }, []);

  // Until the first answer, a viva waiting for feedback is being prepared:
  // never show "no report" for the moment before the effect runs.
  const shown: FeedbackPreparation = !needsFeedback
    ? "idle"
    : preparation === "idle"
      ? "preparing"
      : preparation;
  return { ...result, preparation: shown, retry };
}
