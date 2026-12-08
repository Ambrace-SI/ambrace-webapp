import { describe, expect, test, vi } from "vitest";

import { APIError } from "@/lib/api/axios";
import {
  MAX_REQUESTS,
  PENDING_WAIT_MS,
  prepareFeedback,
} from "@/lib/hooks/use-viva-result";
import type { FeedbackResponse, VivaFeedback } from "@/types/viva";

const FEEDBACK = {
  overview: "You explained why leaves need light.",
  next_goal: "Explain why a plant in the dark turns pale.",
} as VivaFeedback;

const READY: FeedbackResponse = { status: "ready", feedback: FEEDBACK };
const PENDING: FeedbackResponse = { status: "pending", feedback: null };

function harness(answers: (FeedbackResponse | Error)[]) {
  const request = vi.fn(async (sessionId: string) => {
    expect(sessionId).toBe("session-1");
    const next = answers.shift();
    if (!next) throw new Error("no more answers");
    if (next instanceof Error) throw next;
    return next;
  });
  const waits: number[] = [];
  const sleep = vi.fn(async (ms: number) => {
    waits.push(ms);
  });
  return { request, sleep, waits };
}

describe("preparing a viva's feedback", () => {
  test("written on the first ask", async () => {
    const { request, sleep, waits } = harness([READY]);

    const result = await prepareFeedback("session-1", { request, sleep });

    expect(result).toEqual({
      outcome: "ready",
      session: { feedback: FEEDBACK },
    });
    expect(request).toHaveBeenCalledTimes(1);
    expect(waits).toEqual([]);
  });

  test("pending means someone else is writing it: wait, then ask again", async () => {
    const { request, sleep, waits } = harness([PENDING, PENDING, READY]);

    const result = await prepareFeedback("session-1", { request, sleep });

    expect(result.outcome).toBe("ready");
    expect(request).toHaveBeenCalledTimes(3);
    expect(waits).toEqual([PENDING_WAIT_MS, PENDING_WAIT_MS]);
  });

  test.each([
    ["a 503 (the server already retried)", new APIError("Unavailable", 503)],
    ["no answer at all", new APIError("Network Error")],
  ])("%s fails at once, with no retry behind the spinner", async (_, error) => {
    const { request, sleep } = harness([error, READY]);

    const result = await prepareFeedback("session-1", { request, sleep });

    expect(result).toEqual({ outcome: "failed", attempts: 1 });
    expect(request).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test("409 means there is nothing to write from: stop at once", async () => {
    const { request, sleep } = harness([new APIError("No transcript", 409)]);

    const result = await prepareFeedback("session-1", { request, sleep });

    expect(result).toEqual({ outcome: "unavailable", attempts: 1 });
    expect(request).toHaveBeenCalledTimes(1);
    expect(sleep).not.toHaveBeenCalled();
  });

  test("stops asking once the other writer's lease must have ended", async () => {
    const { request, sleep, waits } = harness(
      Array.from({ length: MAX_REQUESTS }, () => PENDING),
    );

    const result = await prepareFeedback("session-1", { request, sleep });

    expect(result).toEqual({ outcome: "failed", attempts: MAX_REQUESTS });
    expect(request).toHaveBeenCalledTimes(MAX_REQUESTS);
    // No wait after the last ask; together the waits outlast the 40 s lease.
    expect(waits).toHaveLength(MAX_REQUESTS - 1);
    expect(waits.reduce((a, b) => a + b, 0)).toBeGreaterThan(40_000);
  });

  test("stops when cancelled, between attempts", async () => {
    let cancelled = false;
    const { request, sleep } = harness([PENDING, READY]);
    sleep.mockImplementation(async () => {
      cancelled = true;
    });

    const result = await prepareFeedback("session-1", {
      request,
      sleep,
      isCancelled: () => cancelled,
    });

    expect(result).toEqual({ outcome: "cancelled", attempts: 1 });
    expect(request).toHaveBeenCalledTimes(1);
  });
});
