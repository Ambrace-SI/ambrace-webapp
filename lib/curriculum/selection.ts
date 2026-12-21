/** Selection rules shared by the setup form and its unconfirmed topic dropdown. */
import { curriculum } from "./selectors";
import type { CurriculumScope, CurriculumSelection } from "./types";
import type { VivaLanguage } from "../../types/profile";
import type { VivaStartRequest } from "../../types/viva";

/** Editable focus for one chapter; empty topic lists mean the entire chapter. */
// Several chapters are always whole chapters: topics narrow one chapter only.
export interface ChapterSelection {
  chapterId: string;
  topicIds: string[];
  customTopics: string[];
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
export function getSelectionView(selection: CurriculumSelectionState) {
  const subjects = curriculum.getSubjects(selection.classLevel);
  const subject = subjects.find((s) => s.id === selection.subjectId);
  const chapters = curriculum.getChapters(selection);
  const selectedChapters = chapters.filter((ch) =>
    selection.chapters.some((s) => s.chapterId === ch.id),
  );
  return {
    classLevels: curriculum.getClassLevels(),
    subjects,
    subject,
    chapters,
    selectedChapters,
    nextAction: !subjects.length
      ? "Try another class"
      : !subject
        ? "Choose a subject"
        : !selectedChapters.length
          ? "Choose a chapter"
          : "Ready when you are",
  };
}
export type CurriculumSelectionView = ReturnType<typeof getSelectionView>;
export type SelectionAction =
  | { type: "class"; value: number }
  | { type: "subject"; value: string }
  | { type: "chapter"; value: string }
  | { type: "all-chapters" }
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
 * Changing class or subject clears dependent choices. A chapter is ticked or
 * unticked; with more than one ticked, every chapter is a whole chapter, so
 * topic picks are dropped. Invalid choices leave state unchanged. The topics
 * action commits a validated dropdown draft.
 */
export function selectionReducer(
  state: CurriculumSelectionState,
  action: SelectionAction,
): CurriculumSelectionState {
  if (action.type === "class")
    return !curriculum.getClassLevels().includes(action.value) ||
      state.classLevel === action.value
      ? state
      : { ...initialSelection, classLevel: action.value };
  if (action.type === "subject")
    return state.subjectId === action.value
      ? state
      : { ...state, subjectId: action.value, chapters: [] };
  const whole = (chapterId: string): ChapterSelection => ({
    chapterId,
    topicIds: [],
    customTopics: [],
  });
  if (action.type === "all-chapters") {
    const all = curriculum.getChapters(state);
    return {
      ...state,
      // A second press clears the list, like any other tick box.
      chapters:
        state.chapters.length === all.length
          ? []
          : all.map((ch) => whole(ch.id)),
    };
  }
  if (action.type === "chapter") {
    const all = curriculum.getChapters(state);
    if (!all.some((ch) => ch.id === action.value)) return state;
    const ticked = state.chapters.some((ch) => ch.chapterId === action.value);
    const ids = all
      .map((ch) => ch.id)
      .filter((id) =>
        id === action.value
          ? !ticked
          : state.chapters.some((ch) => ch.chapterId === id),
      );
    // Left with the one chapter it already had, its topics are kept.
    if (ids.length === 1 && state.chapters.length > 1)
      return { ...state, chapters: [whole(ids[0])] };
    if (ids.length === 1)
      return {
        ...state,
        chapters: [
          state.chapters.find((ch) => ch.chapterId === ids[0]) ?? whole(ids[0]),
        ],
      };
    return { ...state, chapters: ids.map(whole) };
  }
  // Confirm commits the whole draft; reject it if its chapter has changed.
  if (action.type === "topics") {
    if (
      state.chapters.length !== 1 ||
      state.chapters[0].chapterId !== action.value.chapterId
    )
      return state;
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
    return getCurriculumSelection(next) ? next : state;
  }
  // Topics narrow one chapter; with several ticked there is nothing to narrow.
  if (state.chapters.length !== 1) return state;
  return {
    ...state,
    chapters: state.chapters.map((ch) => {
      if (ch.chapterId !== action.chapterId) return ch;
      if (action.type === "topic") {
        if (action.value === ENTIRE_CHAPTER)
          return { ...ch, topicIds: [], customTopics: [] };
        if (
          !curriculum
            .getTopics({ ...state, chapterId: ch.chapterId })
            .some((t) => t.id === action.value)
        )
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
      const preset = curriculum
        .getTopics({ ...state, chapterId: ch.chapterId })
        .find((t) => t.name.toLocaleLowerCase() === name.toLocaleLowerCase());
      if (preset)
        return ch.topicIds.includes(preset.id)
          ? ch
          : { ...ch, topicIds: [...ch.topicIds, preset.id] };
      return { ...ch, customTopics: [...ch.customTopics, name] };
    }),
  };
}

/**
 * Resolve selected IDs into a named selection, or return null when incomplete
 * or invalid. Check each ID under its parent so stale choices cannot cross subjects
 * or chapters. Chapters come out in book order, whatever order they were ticked in.
 */
export function getCurriculumSelection(
  selection: CurriculumSelectionState,
): CurriculumSelection | null {
  const subject = curriculum
    .getSubjects(selection.classLevel)
    .find((s) => s.id === selection.subjectId);
  const catalogChapters = curriculum.getChapters(selection);
  if (
    !subject ||
    selection.chapters.length < 1 ||
    new Set(selection.chapters.map((ch) => ch.chapterId)).size !==
      selection.chapters.length
  )
    return null;
  const chapters: CurriculumSelection["chapters"] = [];
  const order = (chapterId: string) =>
    catalogChapters.findIndex((ch) => ch.id === chapterId);
  for (const selected of [...selection.chapters].sort(
    (a, b) => order(a.chapterId) - order(b.chapterId),
  )) {
    const chapter = catalogChapters.find((ch) => ch.id === selected.chapterId);
    if (
      !chapter ||
      (selection.chapters.length > 1 &&
        (selected.topicIds.length || selected.customTopics.length)) ||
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
    // Custom IDs identify session choices, not entries in the static catalog.
    topics.push(
      ...selected.customTopics.map((name, i) => ({
        id: `custom-topic-${i + 1}`,
        name: name.trim(),
      })),
    );
    if (topics.length > 100) return null;
    chapters.push({ id: chapter.id, name: chapter.name, topics });
  }
  return {
    class_level: selection.classLevel,
    subject_id: subject.id,
    subject_name: subject.name,
    chapters,
  };
}
const CUSTOM_TOPIC_ID = /^custom-topic-\d+$/;

/**
 * The same choice as IDs, which is all the backend is sent: it looks up every
 * name in its own catalog. A student's own topics have no catalog ID, so they
 * travel as text.
 */
export function toScope(selection: CurriculumSelection): CurriculumScope {
  return {
    subject_id: selection.subject_id,
    chapters: selection.chapters.map((chapter) => ({
      id: chapter.id,
      topic_ids: chapter.topics
        .filter((topic) => !CUSTOM_TOPIC_ID.test(topic.id))
        .map((topic) => topic.id),
      custom_topics: chapter.topics
        .filter((topic) => CUSTOM_TOPIC_ID.test(topic.id))
        .map((topic) => topic.name),
    })),
  };
}

/** How a choice reads in one line: its chapter, or how many. */
export function chapterLabel(selection: CurriculumSelection): string {
  return selection.chapters.length === 1
    ? selection.chapters[0].name
    : `${selection.chapters.length} chapters`;
}

/** A named student and a valid choice are required; block duplicate starts while submitting. */
export function canStartViva(
  selection: CurriculumSelectionState,
  studentName: string,
  isSubmitting = false,
) {
  return (
    !isSubmitting &&
    !!studentName.trim() &&
    getCurriculumSelection(selection) !== null
  );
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
  return {
    student_name: studentName.trim(),
    class_level: String(curriculumSelection.class_level),
    topic: `${curriculumSelection.subject_name}: ${chapterLabel(curriculumSelection)}`,
    curriculum_scope: toScope(curriculumSelection),
    session_type: "viva",
    voice_name: voiceName,
    enable_thinking: false,
    thinking_budget: 0,
    language,
  };
}
