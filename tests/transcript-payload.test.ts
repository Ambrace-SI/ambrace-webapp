import { describe, expect, test } from "vitest";

import {
  MAX_TRANSCRIPT_BYTES,
  MAX_TURN_CHARS,
  MAX_TURNS,
  TRANSCRIPT_SOURCE,
  buildTranscript,
  type CaptionEntry,
} from "@/lib/viva/transcript-payload";

const examiner = (text: string, timestamp = 0): CaptionEntry => ({
  role: "assistant",
  text,
  timestamp,
});
const student = (text: string, timestamp = 0): CaptionEntry => ({
  role: "user",
  text,
  timestamp,
});

const bytes = (text: string) => new TextEncoder().encode(text).length;

describe("the transcript sent when a viva ends", () => {
  test("names the pipeline and maps captions to examiner and student turns", () => {
    const transcript = buildTranscript([
      examiner("Why do leaves need light?", 1000),
      student("Light gives the energy to make food.", 4000),
    ]);

    expect(transcript.source).toBe(TRANSCRIPT_SOURCE);
    expect(transcript.source).toBe("gemini-live-v1");
    expect(transcript.turns).toEqual([
      { speaker: "examiner", text: "Why do leaves need light?", at_ms: 0 },
      {
        speaker: "student",
        text: "Light gives the energy to make food.",
        at_ms: 3000,
      },
    ]);
  });

  test("skips empty captions and trims the rest", () => {
    const transcript = buildTranscript([
      examiner("  Hello  "),
      student("   "),
      student(""),
      examiner("Next question?"),
    ]);

    expect(transcript.turns).toEqual([
      { speaker: "examiner", text: "Hello Next question?", at_ms: 0 },
    ]);
  });

  test("joins captions from one speaker in a row into one turn", () => {
    const transcript = buildTranscript([
      examiner("Tell me", 0),
      examiner("about light.", 500),
      student("It is", 2000),
      student("energy.", 2500),
      examiner("Good.", 4000),
    ]);

    expect(transcript.turns.map((t) => [t.speaker, t.text, t.at_ms])).toEqual([
      ["examiner", "Tell me about light.", 0],
      ["student", "It is energy.", 2000],
      ["examiner", "Good.", 4000],
    ]);
  });

  test("keeps captions that were never marked final: the last answer is evidence", () => {
    // The store's entries carry isFinal, but the builder reads only text.
    const entries = [
      { ...examiner("Why?", 0), isFinal: true },
      { ...student("Because of light", 1000), isFinal: false },
    ];

    expect(buildTranscript(entries).turns.at(-1)?.text).toBe(
      "Because of light",
    );
  });

  test("an empty conversation is an empty transcript", () => {
    expect(buildTranscript([])).toEqual({
      source: "gemini-live-v1",
      turns: [],
    });
  });

  test("cuts a turn longer than the server allows", () => {
    const transcript = buildTranscript([
      student("a".repeat(MAX_TURN_CHARS + 500)),
    ]);

    expect(transcript.turns[0].text).toHaveLength(MAX_TURN_CHARS);
  });

  test("drops the earliest turns when there are too many", () => {
    const entries = Array.from({ length: MAX_TURNS + 10 }, (_, i) =>
      i % 2 === 0 ? examiner(`q${i}`, i) : student(`a${i}`, i),
    );

    const transcript = buildTranscript(entries);

    expect(transcript.turns).toHaveLength(MAX_TURNS);
    expect(transcript.turns[0].text).toBe("q10");
    expect(transcript.turns.at(-1)?.text).toBe(`a${MAX_TURNS + 9}`);
  });

  test("drops the earliest turns when Hindi text is over the byte limit", () => {
    // 2,000 Hindi characters are 6,000 UTF-8 bytes: twelve such turns are
    // 72,000 bytes, over 64 KiB, though far under the turn limit.
    const hindi = "अ".repeat(MAX_TURN_CHARS);
    const entries = Array.from({ length: 12 }, (_, i) =>
      i % 2 === 0 ? examiner(hindi, i) : student(hindi, i),
    );

    const transcript = buildTranscript(entries);
    const total = transcript.turns.reduce((sum, t) => sum + bytes(t.text), 0);

    expect(total).toBeLessThanOrEqual(MAX_TRANSCRIPT_BYTES);
    expect(transcript.turns).toHaveLength(10);
    // The latest turns are kept.
    expect(transcript.turns.at(-1)?.speaker).toBe("student");
  });
});
