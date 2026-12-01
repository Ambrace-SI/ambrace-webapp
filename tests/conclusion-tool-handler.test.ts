import assert from "node:assert/strict";
import { test } from "vitest";
import { createToolHandler } from "../lib/hooks/viva/tool-handlers";
import { createAudioPipeline } from "../lib/hooks/viva/audio-pipeline";
import { useVivaStore } from "../lib/store/viva-store";
import { getAuthToken, setTokenGetter } from "../lib/api/axios";
import { buildTranscript } from "../lib/viva/transcript-payload";
import { ConversationState, PlaybackState } from "../types/viva";

const SAVED = { status: "completed" } as const;

/** A short conversation in the store, as the live captions leave it. */
function converse() {
  useVivaStore.getState().addTranscript({
    role: "assistant",
    text: "Why do leaves need light?",
    isFinal: true,
  });
  useVivaStore.getState().addTranscript({
    role: "user",
    text: "Light gives the energy to make food.",
    isFinal: false,
  });
}

test("conclusion saves the conversation once and marks the viva concluded", async () => {
  useVivaStore.getState().resetSession();
  useVivaStore.setState({ sessionId: "existing-report" });
  converse();
  const expected = buildTranscript(useVivaStore.getState().transcripts);
  let writes = 0;
  const handler = createToolHandler({
    setError: (error) => {
      assert.equal(error, null);
    },
    finishConclusion: () => {},
    hasPendingPlayback: () => false,
    isConclusionPendingRef: { current: false },
    getToken: async () => null,
    saveConclusion: async (payload) => {
      writes++;
      assert.deepEqual(payload, {
        viva_session_id: "existing-report",
        transcript: expected,
      });
      return SAVED;
    },
  });
  try {
    // conclude_viva takes no arguments; anything sent with it is ignored.
    await handler("conclude_viva", { score: 7 }, "call-1");
    await handler("conclude_viva", {}, "call-2");
    assert.equal(writes, 1);
    assert.equal(expected.turns.length, 2);
    assert.deepEqual(useVivaStore.getState().conclusionData, {
      sessionId: "existing-report",
    });
  } finally {
    useVivaStore.getState().resetSession();
  }
});

test("repeated Gemini conclusion calls save once per session", async () => {
  useVivaStore.getState().resetSession();
  useVivaStore.setState({ sessionId: "session-one" });
  let writes = 0;
  const handler = createToolHandler({
    setError: () => {},
    finishConclusion: () => {},
    hasPendingPlayback: () => true,
    isConclusionPendingRef: { current: false },
    getToken: async () => null,
    saveConclusion: async () => {
      writes++;
      return SAVED;
    },
  });
  try {
    await Promise.all([
      handler("conclude_viva", {}, "call-1"),
      handler("conclude_viva", {}, "call-2"),
    ]);
    await handler("conclude_viva", {}, "call-3");
    assert.equal(writes, 1);
    useVivaStore.setState({ sessionId: "session-two" });
    await handler("conclude_viva", {}, "call-4");
    assert.equal(writes, 2);
  } finally {
    useVivaStore.getState().resetSession();
  }
});

test("a failed save requests abandonment instead of reporting completion", async () => {
  useVivaStore.getState().resetSession();
  useVivaStore.setState({ sessionId: "session-one" });
  let completed = 0;
  let abandoned = 0;
  const saving = { current: false };
  const handler = createToolHandler({
    setError: () => {},
    finishConclusion: () => {
      completed++;
    },
    hasPendingPlayback: () => false,
    isConclusionPendingRef: { current: false },
    isConclusionSavingRef: saving,
    getToken: async () => null,
    saveConclusion: async () => {
      throw new Error("offline");
    },
    abandonSession: async () => {
      abandoned++;
    },
  });
  try {
    await handler("conclude_viva", {}, "call-1");
    assert.equal(completed, 0);
    assert.equal(abandoned, 1);
    assert.equal(saving.current, false);
    assert.equal(useVivaStore.getState().conclusionData, null);
  } finally {
    useVivaStore.getState().resetSession();
  }
});

test("saved conclusion waits for queued audio even before playback starts", async () => {
  useVivaStore.getState().resetSession();
  useVivaStore.setState({ sessionId: "session-one" });
  const pending = { current: false };
  const playing = { current: false };
  let completed = 0;
  const finishConclusion = () => {
    completed++;
  };
  const pipeline = createAudioPipeline({
    setConversationState: () => {},
    setPlaybackState: () => {},
    isConclusionPendingRef: pending,
    isTurnCompleteRef: { current: true },
    isAudioPlayingRef: playing,
    finishConclusion,
  });
  const handler = createToolHandler({
    setError: () => {},
    finishConclusion,
    hasPendingPlayback: () => true,
    isConclusionPendingRef: pending,
    getToken: async () => null,
    saveConclusion: async () => SAVED,
  });
  try {
    await handler("conclude_viva", {}, "call-1");
    assert.equal(pending.current, true);
    assert.equal(completed, 0);
    const playback = pipeline.createPlaybackCallbacks();
    playback.onPlayStart?.();
    playback.onPlayEnd?.();
    assert.equal(completed, 1);
  } finally {
    useVivaStore.getState().resetSession();
  }
});

test("throwing playback diagnostic does not prevent final conclusion", () => {
  const pending = { current: true };
  let finishes = 0;
  const pipeline = createAudioPipeline({
    setConversationState: () => {},
    setPlaybackState: () => {},
    isConclusionPendingRef: pending,
    isTurnCompleteRef: { current: true },
    isAudioPlayingRef: { current: true },
    finishConclusion: () => {
      finishes++;
    },
  });
  const oldError = console.error;
  console.error = () => {};
  try {
    const callbacks = pipeline.createPlaybackCallbacks({
      onPlayEnd: () => {
        throw new Error("diagnostics");
      },
    });
    callbacks.onPlayEnd?.();
    assert.equal(finishes, 1);
  } finally {
    console.error = oldError;
  }
});

test("cancelled call during token preparation never starts backend write", async () => {
  useVivaStore.getState().resetSession();
  useVivaStore.setState({ sessionId: "session-one" });
  let release!: (token: string) => void;
  let writes = 0;
  let terminalClaims = 0;
  const handler = createToolHandler({
    setError: () => {},
    finishConclusion: () => {},
    hasPendingPlayback: () => false,
    isConclusionPendingRef: { current: false },
    onTerminalCallAccepted: () => {
      terminalClaims++;
    },
    getToken: () =>
      new Promise((resolve) => {
        release = resolve;
      }),
    saveConclusion: async () => {
      writes++;
      return SAVED;
    },
  });
  const pending = handler("conclude_viva", {}, "call-1");
  handler.cancel(["call-1"]);
  release("token");
  await pending;
  assert.equal(writes, 0);
  assert.equal(terminalClaims, 0);
  useVivaStore.getState().resetSession();
});

test("a call without a correlation ID cannot conclude the viva", async () => {
  useVivaStore.getState().resetSession();
  useVivaStore.setState({ sessionId: "session-one" });
  let writes = 0;
  const handler = createToolHandler({
    setError: () => {},
    finishConclusion: () => {},
    hasPendingPlayback: () => false,
    isConclusionPendingRef: { current: false },
    getToken: async () => null,
    saveConclusion: async () => {
      writes++;
      return SAVED;
    },
  });
  await handler("conclude_viva", {});
  assert.equal(writes, 0);
  useVivaStore.getState().resetSession();
});

test("a duplicate cannot disturb a conclusion already saving or saved", async () => {
  useVivaStore.getState().resetSession();
  useVivaStore.setState({ sessionId: "existing-report" });
  let release!: () => void;
  let writes = 0;
  let errors = 0;
  let failures = 0;
  const handler = createToolHandler({
    setError: (error) => {
      if (error) errors++;
    },
    finishConclusion: () => {},
    hasPendingPlayback: () => false,
    isConclusionPendingRef: { current: false },
    getToken: async () => null,
    onConclusionFailure: () => {
      failures++;
    },
    saveConclusion: async () => {
      writes++;
      await new Promise<void>((resolve) => {
        release = resolve;
      });
      return SAVED;
    },
  });
  try {
    const saving = handler("conclude_viva", {}, "original");
    await Promise.resolve();
    await handler("conclude_viva", {}, "duplicate-during-save");
    await handler("conclude_viva", {});
    release();
    await saving;
    await handler("conclude_viva", {}, "duplicate-after-save");
    assert.equal(writes, 1);
    assert.equal(errors, 0);
    assert.equal(failures, 0);
  } finally {
    useVivaStore.getState().resetSession();
  }
});

test("a rejected first conclusion clears stale speaking and exits without saving later", async () => {
  useVivaStore.getState().resetSession();
  useVivaStore.setState({ sessionId: "invalid-report" });
  let conversation = ConversationState.SPEAKING;
  let playback = PlaybackState.PLAYING;
  const playing = { current: true };
  let boundary = 0;
  let failures = 0;
  let writes = 0;
  const pipeline = createAudioPipeline({
    setConversationState: (state) => {
      conversation = state;
    },
    setPlaybackState: (state) => {
      playback = state;
    },
    isConclusionPendingRef: { current: false },
    isTurnCompleteRef: { current: false },
    isAudioPlayingRef: playing,
    finishConclusion: () => {},
  });
  const callbacks = pipeline.createPlaybackCallbacks();
  const handler = createToolHandler({
    setError: () => {},
    finishConclusion: () => {},
    hasPendingPlayback: () => false,
    isConclusionPendingRef: { current: false },
    getToken: async () => null,
    onConclusionRejected: () => {
      pipeline.completeTurn(() => {
        boundary++;
      });
      callbacks.onPlayEnd?.();
    },
    onConclusionFailure: () => {
      failures++;
    },
    saveConclusion: async () => {
      writes++;
      return SAVED;
    },
  });
  try {
    // No call ID: the conclusion cannot be correlated, so it is rejected.
    await handler("conclude_viva", {});
    assert.equal(boundary, 1);
    assert.equal(conversation, ConversationState.LISTENING);
    assert.equal(playback, PlaybackState.IDLE);
    assert.equal(playing.current, false);
    assert.equal(failures, 1);
    await handler("conclude_viva", {}, "late");
    assert.equal(writes, 0);
    assert.equal(failures, 1);
  } finally {
    useVivaStore.getState().resetSession();
  }
});

test("saving the conversation never replaces the app's source of fresh tokens", async () => {
  useVivaStore.getState().resetSession();
  useVivaStore.setState({ sessionId: "fresh-token" });
  // The app registers one token source at start-up. An earlier version froze
  // the token in use at the end of a viva, so every later request reused it
  // until it expired.
  const tokens = ["first", "second", "third"];
  setTokenGetter(async () => tokens.shift() ?? null);
  const handler = createToolHandler({
    setError: () => {},
    finishConclusion: () => {},
    hasPendingPlayback: () => false,
    isConclusionPendingRef: { current: false },
    getToken: getAuthToken,
    saveConclusion: async () => SAVED,
  });
  try {
    await handler("conclude_viva", {}, "call-1");

    assert.equal(await getAuthToken(), "second");
    assert.equal(await getAuthToken(), "third");
  } finally {
    setTokenGetter(async () => null);
    useVivaStore.getState().resetSession();
  }
});
