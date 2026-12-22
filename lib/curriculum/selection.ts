/** Selection rules shared by the setup form and its unconfirmed topic dropdown. */
import type {
  CurriculumChapter,
  CurriculumScope,
  CurriculumSelection,
  CurriculumSubject,
} from "./types";
import type { VivaLanguage } from "../../types/profile";
import type { VivaStartRequest } from "../../types/viva";

/** Editable focus for one chapter; empty topic lists mean the entire chapter. */
export interface ChapterSelection {
  chapterId: string;
  topicIds: string[];
  customTopics: string[];
}
/** What the choices are made from: a class's subjects and the open subject's chapters. */
export interface Catalog {
  subjects: readonly CurriculumSubject[];
  chapters: readonly CurriculumChapter[];
}
/** IDs are kept in form state; names are resolved from the catalog at submission. */
export interface CurriculumSelectionState {
  classLevel: number;
  subjectId: string;
  chapters: ChapterSelection[];
}
export const initialSelection: CurriculumSelectionState = {
  classLevel: 5,
  subjectId: "",
  chapters: [],
};
/** UI-only choice: it clears topic filters and is never sent as a catalog topic. */
export const ENTIRE_CHAPTER = "entire-chapter";
/** Match the backend custom-topic limit: nonblank, single-line text up to 100 characters. */
export const validCustomTopic = (value: string) =>
  !!value.trim() &&
  value.trim().length <= 100 &&
  !/[\u0000-\u001f\u007f]/.test(value);

/** Derive dropdown choices from their parents. */
export function getSelectionView(
  selection: CurriculumSelectionState,
  { subjects, chapters }: Catalog,
) {
  return {
    subjects,
    subject: subjects.find((s) => s.id === selection.subjectId),
    chapters,
    selectedChapters: chapters.filter((ch) =>
      selection.chapters.some((s) => s.chapterId === ch.id),
    ),
  };
}
export type SelectionAction =
  | { type: "subject"; value: string }
  | { type: "chapter"; value: string }
  | { type: "topics"; value: ChapterSelection }
  | { type: "topic"; chapterId: string; value: string }
  | {
      type: "custom-topic" | "remove-custom-topic";
      chapterId: string;
      value: string;
    };
const toggle = (values: string[], value: string) =>
  values.includes(value)
    ? values.filter((v) => v !== value)
    : [...values, value];

/**
 * Apply a selection change without mutating the current state.
 * Changing subject clears dependent choices; changing chapter replaces the
 * single chapter and starts with entire-chapter coverage. Invalid choices
 * leave state unchanged. The topics action commits a validated dropdown draft.
 * `chapters` are those of the chosen subject.
 */
export function selectionReducer(
  state: CurriculumSelectionState,
  action: SelectionAction,
  chapters: readonly CurriculumChapter[],
): CurriculumSelectionState {
  const topicsOf = (chapterId: string) =>
    chapters.find((ch) => ch.id === chapterId)?.topics ?? [];
  if (action.type === "subject")
    return state.subjectId === action.value
      ? state
      : { ...state, subjectId: action.value, chapters: [] };
  if (action.type === "chapter") {
    if (!chapters.some((ch) => ch.id === action.value)) return state;
    if (
      state.chapters.length === 1 &&
      state.chapters[0].chapterId === action.value
    )
      return state;
    return {
      ...state,
      chapters: [{ chapterId: action.value, topicIds: [], customTopics: [] }],
    };
  }
  // Confirm commits the whole draft; reject it if its chapter has changed.
  if (action.type === "topics") {
    if (state.chapters[0]?.chapterId !== action.value.chapterId) return state;
    const next = {
      ...state,
      chapters: [
        {
          ...action.value,
          topicIds: [...action.value.topicIds],
          customTopics: [...action.value.customTopics],
        },
      ],
    };
    return validChapter(next.chapters[0], chapters) ? next : state;
  }
  return {
    ...state,
    chapters: state.chapters.map((ch) => {
      if (ch.chapterId !== action.chapterId) return ch;
      if (action.type === "topic") {
        if (action.value === ENTIRE_CHAPTER)
          return { ...ch, topicIds: [], customTopics: [] };
        if (!topicsOf(ch.chapterId).some((t) => t.id === action.value))
          return ch;
        return { ...ch, topicIds: toggle(ch.topicIds, action.value) };
      }
      const name = action.value.trim();
      if (action.type === "remove-custom-topic")
        return {
          ...ch,
          customTopics: ch.customTopics.filter((t) => t !== name),
        };
      if (
        !validCustomTopic(name) ||
        ch.customTopics.some(
          (t) => t.toLocaleLowerCase() === name.toLocaleLowerCase(),
        ) ||
        ch.customTopics.length >= 20
      )
        return ch;
      // Typing an existing topic selects its catalog ID instead of creating a duplicate.
      const preset = topicsOf(ch.chapterId).find(
        (t) => t.name.toLocaleLowerCase() === name.toLocaleLowerCase(),
      );
      if (preset)
        return ch.topicIds.includes(preset.id)
          ? ch
          : { ...ch, topicIds: [...ch.topicIds, preset.id] };
      return { ...ch, customTopics: [...ch.customTopics, name] };
    }),
  };
}

/** One chapter's picks with their names, or null when any of them is invalid. */
function validChapter(
  selected: ChapterSelection,
  chapters: readonly CurriculumChapter[],
): CurriculumSelection["chapters"][number] | null {
  const chapter = chapters.find((ch) => ch.id === selected.chapterId);
  if (
    !chapter ||
    selected.customTopics.length > 20 ||
    selected.customTopics.some((t) => !validCustomTopic(t)) ||
    new Set(selected.topicIds).size !== selected.topicIds.length ||
    new Set(selected.customTopics.map((t) => t.trim().toLocaleLowerCase()))
      .size !== selected.customTopics.length
  )
    return null;
  const topics: { id: string; name: string }[] = [];
  for (const id of selected.topicIds) {
    const topic = chapter.topics.find((t) => t.id === id);
    if (!topic) return null;
    topics.push({ id: topic.id, name: topic.name });
  }
  // Custom IDs identify session choices, not entries in the catalog.
  topics.push(
    ...selected.customTopics.map((name, i) => ({
      id: `custom-topic-${i + 1}`,
      name: name.trim(),
    })),
  );
  return { id: chapter.id, name: chapter.name, topics };
}

/**
 * Resolve selected IDs into a named selection of one chapter, or return null
 * when incomplete or invalid. Each ID is checked under its parent, so a stale
 * choice cannot cross subjects or chapters.
 */
export function getCurriculumSelection(
  selection: CurriculumSelectionState,
  { subjects, chapters }: Catalog,
): CurriculumSelection | null {
  const subject = subjects.find((s) => s.id === selection.subjectId);
  if (!subject || selection.chapters.length !== 1) return null;
  const chapter = validChapter(selection.chapters[0], chapters);
  if (!chapter) return null;
  return {
    class_level: selection.classLevel,
    subject_id: subject.id,
    subject_name: subject.name,
    chapters: [chapter],
  };
}
const CUSTOM_TOPIC_ID = /^custom-topic-\d+$/;

/**
 * The same one-chapter choice as IDs, which is all the backend is sent: it looks up every
 * name in its own catalog. A student's own topics have no catalog ID, so they
 * travel as text.
 */
export function toScope(selection: CurriculumSelection): CurriculumScope {
  const [chapter] = selection.chapters;
  const own = (topic: { id: string }) => CUSTOM_TOPIC_ID.test(topic.id);
  return {
    subject_id: selection.subject_id,
    chapter_id: chapter.id,
    topic_ids: chapter.topics.filter((t) => !own(t)).map((t) => t.id),
    custom_topics: chapter.topics.filter(own).map((t) => t.name),
  };
}

/**
 * Convert a resolved selection into the backend start contract.
 * curriculum_scope is what the viva covers. The readable topic string is a
 * fallback title only: the backend names the session from its own catalog.
 * `language` is the student's saved preference, which the examiner speaks in.
 */
export function mapVivaRequest(
  studentName: string,
  voiceName: string,
  curriculumSelection: CurriculumSelection,
  language: VivaLanguage,
): VivaStartRequest {
  const [chapter] = curriculumSelection.chapters;
  return {
    student_name: studentName.trim(),
    class_level: String(curriculumSelection.class_level),
    topic: chapter.topics.length
      ? `${chapter.name}: ${chapter.topics.map((t) => t.name).join(", ")}`
      : chapter.name,
    curriculum_scope: toScope(curriculumSelection),
    session_type: "viva",
    voice_name: voiceName,
    enable_thinking: false,
    thinking_budget: 0,
    language,
  };
}
