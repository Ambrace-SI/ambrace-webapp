import { describe, expect, test, vi } from "vitest";

import { APIError } from "@/lib/api/axios";
import {
  BUSY_WAIT_MS,
  FIRST_WAIT_MS,
  MAX_WAIT_MS,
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

  test("pending means it is being written: a longer first wait, then shorter ones", async () => {
    const { request, sleep, waits } = harness([
      PENDING,
      PENDING,
      PENDING,
      READY,
    ]);

    const result = await prepareFeedback("session-1", { request, sleep });

    expect(result.outcome).toBe("ready");
    expect(request).toHaveBeenCalledTimes(4);
    expect(waits).toEqual([FIRST_WAIT_MS, PENDING_WAIT_MS, PENDING_WAIT_MS]);
    expect(waits).toEqual([10_000, 5_000, 5_000]);
  });

  test("pending then ready waits once", async () => {
    const { request, sleep, waits } = harness([PENDING, READY]);

    const result = await prepareFeedback("session-1", { request, sleep });

    expect(result.outcome).toBe("ready");
    expect(waits).toEqual([FIRST_WAIT_MS]);
  });

  test("a 429 means asked too often: wait and ask again, not a failure", async () => {
    const { request, sleep, waits } = harness([
      new APIError("Too many requests", 429),
      READY,
    ]);

    const result = await prepareFeedback("session-1", { request, sleep });

    expect(result.outcome).toBe("ready");
    expect(request).toHaveBeenCalledTimes(2);
    expect(waits).toEqual([BUSY_WAIT_MS]);
  });

  test("the first pending after a 429 still gets the longer wait", async () => {
    const { request, sleep, waits } = harness([
      new APIError("Too many requests", 429),
      PENDING,
      PENDING,
      READY,
    ]);

    await prepareFeedback("session-1", { request, sleep });

    expect(waits).toEqual([BUSY_WAIT_MS, FIRST_WAIT_MS, PENDING_WAIT_MS]);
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

  test.each<[string, () => FeedbackResponse | Error]>([
    ["pending", () => PENDING],
    ["a 429", () => new APIError("Too many requests", 429)],
  ])(
    "%s for ever: stops once the wait has outlasted any run",
    async (_, answer) => {
      const { request, sleep, waits } = harness(
        Array.from({ length: 100 }, answer),
      );

      const result = await prepareFeedback("session-1", { request, sleep });

      // One last ask after the full wait, then no further sleep.
      expect(result).toEqual({ outcome: "failed", attempts: waits.length + 1 });
      expect(request).toHaveBeenCalledTimes(waits.length + 1);
      expect(waits.reduce((x, y) => x + y, 0)).toBe(MAX_WAIT_MS);
      expect(MAX_WAIT_MS).toBe(150_000);
    },
  );

  test("the last wait is cut short so the waits never pass the limit", async () => {
    // 10 s and 5 s of pending, then 10 s waits: the fourteenth would overshoot.
    const { request, sleep, waits } = harness([
      PENDING,
      PENDING,
      ...Array.from({ length: 100 }, () => new APIError("Too many", 429)),
    ]);

    const result = await prepareFeedback("session-1", { request, sleep });

    expect(result.outcome).toBe("failed");
    expect(waits.at(-1)).toBe(5_000);
    expect(waits.reduce((x, y) => x + y, 0)).toBe(MAX_WAIT_MS);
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
