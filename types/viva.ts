/**
 * TypeScript type definitions for the Viva Examination System
 */

import type {
  CurriculumScope,
  CurriculumSelection,
} from "../lib/curriculum/types";
import type { VivaLanguage } from "./profile";

/** Backend start payload: the resolved selection defines scope; topic is the readable session label. */
export interface VivaStartRequest {
  /** What the viva covers, as catalog IDs. */
  curriculum_scope?: CurriculumScope;
  /** The older shape, with names from the app; kept for reading old records. */
  curriculum_selection?: CurriculumSelection;
  student_name: string;
  // Note: user_id removed - now extracted from JWT on server-side
  topic: string;
  class_level: string;
  session_type?: string;
  voice_name?: string;
  enable_thinking?: boolean;
  thinking_budget?: number;
  /** The student's saved language. The server uses English without it. */
  language?: VivaLanguage;
}

export interface VivaStartResponse {
  viva_session_id: string;
  ephemeral_token: string;
  google_model: string;
  session_duration_minutes: number;
  voice_name: string;
  vad_profile?: string | null;
  google_api_version?: string;
  token_expires_at?: string | null;
  new_session_expires_at?: string | null;
  session_deadline_at?: string | null;
  session_resumption_enabled?: boolean;
}

// --- Feedback: written from the transcript after the viva ends. No score. ---

/**
 * Where the student is on one concept, judged only from what they said:
 * a growth stage, never a mark. `null` means in scope but not really tested.
 */
export type Stage = "starting" | "building" | "secure" | "extending";
export const STAGES: readonly Stage[] = [
  "starting",
  "building",
  "secure",
  "extending",
];

/**
 * The stages read as a path a student walks, in their words rather than
 * ours. They describe one idea in one conversation, never the student.
 */
export const STAGE_LABELS: Record<Stage, string> = {
  starting: "Starting out",
  building: "Building",
  secure: "Got it",
  extending: "Going further",
};

export type Support = "independent" | "after_hint" | "explained_to_them";

export interface ConceptFinding {
  concept: string;
  stage: Stage | null;
  support: Support;
  evidence: string;
  turn_refs: string[];
}

export interface EvidencedPoint {
  point: string;
  turn_refs: string[];
}

export interface GapPoint extends EvidencedPoint {
  misconception: string | null;
}

export interface NextStep {
  action: string;
  /** How the student can tell, on their own, that they have got it. */
  how_to_check: string;
}

/** Concepts at each stage, counted by the server from `concepts`. */
export type StageCounts = Record<Stage, number>;

/** The student's feedback on one viva, as the server stores and returns it. */
export interface VivaFeedback {
  overview: string;
  next_goal: string;
  concepts: ConceptFinding[];
  strengths: EvidencedPoint[];
  areas_to_work_on: GapPoint[];
  next_steps: NextStep[];
  coverage_note: string;
  /** `insufficient_evidence`: the student said too little to assess. */
  evidence_status: "assessed" | "insufficient_evidence";
  progress: StageCounts;
  generator_id: string;
}

// --- Transcript: what the browser sends when the viva ends ---

export interface TranscriptTurn {
  speaker: "examiner" | "student";
  text: string;
  at_ms?: number | null;
}

export interface Transcript {
  /** Which pipeline produced the turns, so reports can be compared across providers. */
  source: string;
  turns: TranscriptTurn[];
}

// Session Object
export interface VivaSession {
  viva_session_id: string;
  student_name: string;
  title: string;
  topic: string;
  class_level: string;
  status: string;
  started_at: string;
  ended_at?: string | null;
  /** Null until written; ask `requestFeedback` for it. */
  feedback?: VivaFeedback | null;
  transcript?: Transcript | null;
}

export interface ConcludeVivaRequest {
  viva_session_id: string;
  transcript: Transcript;
}

export interface ConcludeVivaResponse {
  status: "completed";
}

/** `pending`: another request is writing it; ask again shortly. */
export interface FeedbackResponse {
  status: "ready" | "pending";
  feedback: VivaFeedback | null;
}

export enum SessionState {
  IDLE = "idle",
  STARTING = "starting",
  ACTIVE = "active",
  PAUSED = "paused",
  CONCLUDING = "concluding",
  COMPLETED = "completed",
  ERROR = "error",
}

export enum MicrophoneState {
  IDLE = "idle",
  ACTIVE = "active",
}

export enum ConversationState {
  LISTENING = "listening",
  THINKING = "thinking",
  SPEAKING = "speaking",
}

export enum PlaybackState {
  IDLE = "idle",
  PLAYING = "playing",
}

/**
 * The examiner's voice for every viva. Students are not asked to choose one
 * for now, to keep starting a viva simple; the list below is what the voice
 * service accepts, kept for when the choice returns.
 */
export const DEFAULT_VOICE = "Kore";

export const AVAILABLE_VOICES = [
  { value: "Kore", label: "Kore (Default)" },
  { value: "Puck", label: "Puck" },
  { value: "Charon", label: "Charon" },
  { value: "Aoede", label: "Aoede" },
  { value: "Fenrir", label: "Fenrir" },
] as const;

export interface VivaSessionSummary {
  viva_session_id: string;
  title: string;
  topic: string;
  class_level: string;
  started_at: string;
  session_type: string;
  status: string;
}

export interface HistoryResponse {
  next_cursor?: string | null;
  sessions: VivaSessionSummary[];
}
