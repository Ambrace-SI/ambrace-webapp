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

// "pending" means another request (another tab, say) holds the server's 40 s
// lease and is writing the feedback: asking every 2 s for 50 s outlasts it.
export const PENDING_WAIT_MS = 2000;
export const MAX_REQUESTS = 25;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Ask the server for this viva's feedback, once.
 *
 * The server makes one model call and already retries it once, so a failed
 * answer (503, or none at all) is final for this round: the student sees it
 * at once, with a button to try again, instead of a spinner while we retry.
 * Only "pending" is asked again, because then the feedback is being written
 * and will be ready shortly. A 409 means there is nothing to write from.
 */
export async function prepareFeedback(
  sessionId: string,
  options: {
    request?: typeof requestFeedback;
    sleep?: (ms: number) => Promise<unknown>;
    isCancelled?: () => boolean;
  } = {},
): Promise<
  | { outcome: "ready"; session: Partial<VivaSession> }
  | { outcome: "failed" | "unavailable" | "cancelled"; attempts: number }
> {
  const request = options.request ?? requestFeedback;
  const sleep = options.sleep ?? wait;
  const cancelled = options.isCancelled ?? (() => false);

  for (let attempt = 1; attempt <= MAX_REQUESTS; attempt++) {
    if (cancelled()) return { outcome: "cancelled", attempts: attempt - 1 };
    try {
      const response = await request(sessionId);
      if (response.status === "ready" && response.feedback) {
        return { outcome: "ready", session: { feedback: response.feedback } };
      }
    } catch (error) {
      const outcome = httpStatus(error) === 409 ? "unavailable" : "failed";
      return { outcome, attempts: attempt };
    }
    if (attempt < MAX_REQUESTS) await sleep(PENDING_WAIT_MS);
  }
  return { outcome: "failed", attempts: MAX_REQUESTS };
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
