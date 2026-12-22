import assert from "node:assert/strict";
import { test } from "vitest";

import {
  ENTIRE_CHAPTER,
  getCurriculumSelection,
  getSelectionView,
  mapVivaRequest,
  selectionReducer,
  type Catalog,
  type CurriculumSelectionState,
  type SelectionAction,
} from "../lib/curriculum/selection";
import { chaptersOf, classSubjects } from "./helpers/catalog-api";

const SCIENCE = { classLevel: 7, subjectId: "science" };
const CATALOG: Catalog = {
  subjects: classSubjects(7).subjects,
  chapters: chaptersOf(7, "science"),
};

const chapters = () => CATALOG.chapters;
const empty = (): CurriculumSelectionState => ({ ...SCIENCE, chapters: [] });
const reduce = (state: CurriculumSelectionState, action: SelectionAction) =>
  selectionReducer(state, action, CATALOG.chapters);
const tick = (state: CurriculumSelectionState, chapterId: string) =>
  reduce(state, { type: "chapter", value: chapterId });
const one = () => tick(empty(), chapters()[1].id);

test("the view names the chosen subject and chapter", () => {
  const view = getSelectionView(one(), CATALOG);
  assert.equal(view.subject?.id, "science");
  assert.deepEqual(
    view.selectedChapters.map((ch) => ch.id),
    [chapters()[1].id],
  );
});

test("choosing a chapter replaces the one before, and unknown ones are ignored", () => {
  const [first, second] = chapters();
  let state = tick(empty(), second.id);
  state = tick(state, first.id);
  assert.deepEqual(
    state.chapters.map((ch) => ch.chapterId),
    [first.id],
  );
  assert.equal(tick(state, "missing"), state);
  // Choosing the same chapter again keeps it, and its topics.
  assert.equal(tick(state, first.id), state);
});

test("topics narrow the chapter and are dropped when another is chosen", () => {
  const chapter = chapters().find((ch) => ch.topics.length)!;
  const topic = chapter.topics[0];
  let state = tick(empty(), chapter.id);
  state = reduce(state, {
    type: "topic",
    chapterId: chapter.id,
    value: topic.id,
  });
  state = reduce(state, {
    type: "custom-topic",
    chapterId: chapter.id,
    value: "  My own idea ",
  });
  assert.deepEqual(state.chapters[0].topicIds, [topic.id]);
  assert.deepEqual(state.chapters[0].customTopics, ["My own idea"]);

  const other = chapters().find((ch) => ch.id !== chapter.id)!;
  const moved = tick(state, other.id);
  assert.deepEqual(moved.chapters, [
    { chapterId: other.id, topicIds: [], customTopics: [] },
  ]);
});

test("custom topics deduplicate, match presets, can be removed, and whole chapter clears all", () => {
  const chapter = chapters().find((ch) => ch.topics.length)!;
  const add = (state: CurriculumSelectionState, value: string) =>
    reduce(state, {
      type: "custom-topic",
      chapterId: chapter.id,
      value,
    });
  let state = add(tick(empty(), chapter.id), "Extra");
  assert.deepEqual(add(state, "extra"), state);
  assert.deepEqual(add(state, "x".repeat(101)), state);
  state = add(state, chapter.topics[0].name.toUpperCase());
  assert.deepEqual(state.chapters[0].topicIds, [chapter.topics[0].id]);
  state = reduce(state, {
    type: "remove-custom-topic",
    chapterId: chapter.id,
    value: "Extra",
  });
  assert.deepEqual(state.chapters[0].customTopics, []);
  state = reduce(state, {
    type: "topic",
    chapterId: chapter.id,
    value: ENTIRE_CHAPTER,
  });
  assert.deepEqual(state.chapters[0].topicIds, []);
});

test("changing subject discards the chapter chosen under it", () => {
  assert.deepEqual(
    reduce(one(), { type: "subject", value: "mathematics" }).chapters,
    [],
  );
});

test("stale, duplicated or invalid selections cannot start", () => {
  const [first, second] = chapters();
  const whole = (chapterId: string) => ({
    chapterId,
    topicIds: [],
    customTopics: [],
  });
  assert.equal(getCurriculumSelection(empty(), CATALOG), null);
  for (const bad of [
    { ...SCIENCE, chapters: [whole("missing")] },
    { ...SCIENCE, chapters: [whole(first.id), whole(first.id)] },
    { ...SCIENCE, subjectId: "nope", chapters: [whole(first.id)] },
    { ...SCIENCE, chapters: [{ ...whole(first.id), topicIds: ["missing"] }] },
    {
      ...SCIENCE,
      chapters: [{ ...whole(first.id), customTopics: ["a\nb"] }],
    },
    // One chapter at a time.
    { ...SCIENCE, chapters: [whole(first.id), whole(second.id)] },
  ])
    assert.equal(getCurriculumSelection(bad, CATALOG), null);
  assert.ok(getCurriculumSelection(one(), CATALOG));
});

test("the request carries IDs only, with the student's own topics as text", () => {
  const chapter = chapters().find((ch) => ch.topics.length)!;
  let state = tick(empty(), chapter.id);
  state = reduce(state, {
    type: "topics",
    value: {
      chapterId: chapter.id,
      topicIds: [chapter.topics[0].id],
      customTopics: ["Stem cells"],
    },
  });
  const selection = getCurriculumSelection(state, CATALOG)!;
  const request = mapVivaRequest(" Asha ", "Kore", selection, "hi");

  assert.deepEqual(request.curriculum_scope, {
    subject_id: "science",
    chapter_id: chapter.id,
    topic_ids: [chapter.topics[0].id],
    custom_topics: ["Stem cells"],
  });
  assert.equal(request.curriculum_selection, undefined);
  assert.equal(request.student_name, "Asha");
  assert.equal(request.class_level, "7");
  assert.equal(request.language, "hi");
});
