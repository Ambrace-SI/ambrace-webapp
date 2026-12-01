import type { Transcript, TranscriptTurn } from "@/types/viva";

/** The caption entries the live session keeps, as far as a transcript needs them. */
export type CaptionEntry = {
  role: "user" | "assistant";
  text: string;
  timestamp: number;
};

/** Which pipeline produced these turns, so feedback can be compared across providers. */
export const TRANSCRIPT_SOURCE = "gemini-live-v1";

// The server's limits (app/evaluation/contracts.py). Staying inside them means
// concluding can never fail on size and lose the viva.
export const MAX_TURN_CHARS = 2000;
export const MAX_TURNS = 400;
export const MAX_TRANSCRIPT_BYTES = 65536;

const encoder = new TextEncoder();
const bytes = (text: string) => encoder.encode(text).length;

/**
 * The viva as turns for the server, built from the live captions.
 *
 * - Every entry with text counts, final or not: the student's last answer may
 *   not have been marked final before the examiner closed, and it is evidence.
 * - Consecutive entries from one speaker are one turn: speech is transcribed
 *   in segments, and a turn is what the evaluation reasons about.
 * - The limits are kept here. A turn longer than the per-turn limit is cut;
 *   if the whole is still too large, the earliest turns go first, because the
 *   greeting and the first question carry the least evidence.
 */
export function buildTranscript(entries: readonly CaptionEntry[]): Transcript {
  const start = entries[0]?.timestamp ?? 0;
  const turns: TranscriptTurn[] = [];

  for (const entry of entries) {
    const text = entry.text.trim();
    if (!text) continue;
    const speaker = entry.role === "user" ? "student" : "examiner";
    const previous = turns.at(-1);
    if (previous?.speaker === speaker) {
      previous.text = `${previous.text} ${text}`;
    } else {
      turns.push({
        speaker,
        text,
        at_ms: Math.max(0, entry.timestamp - start),
      });
    }
  }

  for (const turn of turns) turn.text = turn.text.slice(0, MAX_TURN_CHARS);

  let total = turns.reduce((sum, turn) => sum + bytes(turn.text), 0);
  while (turns.length > MAX_TURNS || total > MAX_TRANSCRIPT_BYTES) {
    const dropped = turns.shift();
    if (!dropped) break;
    total -= bytes(dropped.text);
  }

  return { source: TRANSCRIPT_SOURCE, turns };
}
