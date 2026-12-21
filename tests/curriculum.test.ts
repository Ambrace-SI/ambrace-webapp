import assert from "node:assert/strict";
import { beforeAll, test, vi } from "vitest";

vi.mock("../lib/api/curriculum", () => import("./helpers/catalog-api"));

import { createCatalog, curriculum } from "../lib/curriculum/selectors";
import {
  ENTIRE_CHAPTER,
  canStartViva,
  chapterLabel,
  getCurriculumSelection,
  getSelectionView,
  initialSelection,
  mapVivaRequest,
  selectionReducer,
  toScope,
  type CurriculumSelectionState,
} from "../lib/curriculum/selection";
import {
  TEST_CATALOG_VERSION,
  classSubjects,
  subjectDetail,
} from "./helpers/catalog-api";

const SCIENCE = { classLevel: 7, subjectId: "science" };

beforeAll(async () => {
  await curriculum.loadClass(7);
  await curriculum.loadSubject(7, "science");
  await curriculum.loadSubject(7, "mathematics");
});

const chapters = () => curriculum.getChapters(SCIENCE);
const empty = (): CurriculumSelectionState => ({ ...SCIENCE, chapters: [] });
const tick = (state: CurriculumSelectionState, chapterId: string) =>
  selectionReducer(state, { type: "chapter", value: chapterId });
const one = () => tick(empty(), chapters()[1].id);

/** A storage that behaves like the browser's, kept in memory. */
function memoryStore() {
  const items = new Map<string, string>();
  return {
    items,
    get length() {
      return items.size;
    },
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

test("subjects and chapters are scoped to their class and subject", () => {
  assert.ok(curriculum.getSubjects(7).some((s) => s.id === "science"));
  assert.deepEqual(curriculum.getSubjects(8), []);
  assert.ok(chapters().length > 3);
  assert.deepEqual(
    curriculum.getChapters({ classLevel: 7, subjectId: "nope" }),
    [],
  );
  const view = getSelectionView(one());
  assert.equal(view.subject?.id, "science");
  assert.deepEqual(
    view.selectedChapters.map((ch) => ch.id),
    [chapters()[1].id],
  );
});

test("chapters are ticked and unticked, and unknown ones are ignored", () => {
  const [first, second] = chapters();
  let state = tick(empty(), second.id);
  state = tick(state, first.id);
  // Book order, whatever order they were ticked in.
  assert.deepEqual(
    state.chapters.map((ch) => ch.chapterId),
    [first.id, second.id],
  );
  assert.equal(tick(state, "missing"), state);
  assert.deepEqual(tick(tick(state, first.id), second.id).chapters, []);
});

test("all chapters ticks everything, and again clears it", () => {
  const all = selectionReducer(one(), { type: "all-chapters" });
  assert.equal(all.chapters.length, chapters().length);
  assert.deepEqual(
    selectionReducer(all, { type: "all-chapters" }).chapters,
    [],
  );
});

test("topics narrow one chapter and are dropped when a second is ticked", () => {
  const chapter = chapters().find((ch) => ch.topics.length)!;
  const topic = chapter.topics[0];
  let state = tick(empty(), chapter.id);
  state = selectionReducer(state, {
    type: "topic",
    chapterId: chapter.id,
    value: topic.id,
  });
  state = selectionReducer(state, {
    type: "custom-topic",
    chapterId: chapter.id,
    value: "  My own idea ",
  });
  assert.deepEqual(state.chapters[0].topicIds, [topic.id]);
  assert.deepEqual(state.chapters[0].customTopics, ["My own idea"]);

  const other = chapters().find((ch) => ch.id !== chapter.id)!;
  const wide = tick(state, other.id);
  assert.ok(wide.chapters.every((ch) => !ch.topicIds.length));
  assert.ok(wide.chapters.every((ch) => !ch.customTopics.length));
  // With several chapters there is nothing to narrow.
  assert.equal(
    selectionReducer(wide, {
      type: "topic",
      chapterId: chapter.id,
      value: topic.id,
    }),
    wide,
  );
});

test("custom topics deduplicate, match presets, can be removed, and whole chapter clears all", () => {
  const chapter = chapters().find((ch) => ch.topics.length)!;
  const add = (state: CurriculumSelectionState, value: string) =>
    selectionReducer(state, {
      type: "custom-topic",
      chapterId: chapter.id,
      value,
    });
  let state = add(tick(empty(), chapter.id), "Extra");
  assert.deepEqual(add(state, "extra"), state);
  assert.deepEqual(add(state, "x".repeat(101)), state);
  state = add(state, chapter.topics[0].name.toUpperCase());
  assert.deepEqual(state.chapters[0].topicIds, [chapter.topics[0].id]);
  state = selectionReducer(state, {
    type: "remove-custom-topic",
    chapterId: chapter.id,
    value: "Extra",
  });
  assert.deepEqual(state.chapters[0].customTopics, []);
  state = selectionReducer(state, {
    type: "topic",
    chapterId: chapter.id,
    value: ENTIRE_CHAPTER,
  });
  assert.deepEqual(state.chapters[0].topicIds, []);
});

test("changing class or subject discards what was chosen under it", () => {
  const state = one();
  assert.deepEqual(
    selectionReducer(state, { type: "subject", value: "mathematics" }).chapters,
    [],
  );
  assert.deepEqual(selectionReducer(state, { type: "class", value: 8 }), {
    ...initialSelection,
    classLevel: 8,
  });
  assert.equal(selectionReducer(state, { type: "class", value: 99 }), state);
});

test("stale, duplicated or invalid selections cannot start", () => {
  const [first, second] = chapters();
  const whole = (chapterId: string) => ({
    chapterId,
    topicIds: [],
    customTopics: [],
  });
  assert.equal(getCurriculumSelection(empty()), null);
  for (const bad of [
    { ...SCIENCE, chapters: [whole("missing")] },
    { ...SCIENCE, chapters: [whole(first.id), whole(first.id)] },
    { ...SCIENCE, subjectId: "nope", chapters: [whole(first.id)] },
    { ...SCIENCE, chapters: [{ ...whole(first.id), topicIds: ["missing"] }] },
    {
      ...SCIENCE,
      chapters: [{ ...whole(first.id), customTopics: ["a\nb"] }],
    },
    // Topics with several chapters.
    {
      ...SCIENCE,
      chapters: [{ ...whole(first.id), customTopics: ["x"] }, whole(second.id)],
    },
  ])
    assert.equal(getCurriculumSelection(bad), null);
  assert.equal(canStartViva(one(), "Asha"), true);
  assert.equal(canStartViva(one(), "  "), false);
  assert.equal(canStartViva(one(), "Asha", true), false);
});

test("the request carries IDs only, with the student's own topics as text", () => {
  const chapter = chapters().find((ch) => ch.topics.length)!;
  let state = tick(empty(), chapter.id);
  state = selectionReducer(state, {
    type: "topics",
    value: {
      chapterId: chapter.id,
      topicIds: [chapter.topics[0].id],
      customTopics: ["Stem cells"],
    },
  });
  const selection = getCurriculumSelection(state)!;
  assert.equal(chapterLabel(selection), chapter.name);
  const request = mapVivaRequest(" Asha ", "Kore", selection, "hi");

  assert.deepEqual(request.curriculum_scope, {
    subject_id: "science",
    chapters: [
      {
        id: chapter.id,
        topic_ids: [chapter.topics[0].id],
        custom_topics: ["Stem cells"],
      },
    ],
  });
  assert.equal(request.curriculum_selection, undefined);
  assert.equal(request.student_name, "Asha");
  assert.equal(request.class_level, "7");
  assert.equal(request.language, "hi");
});

test("several chapters are sent whole, in book order", () => {
  const [first, second, third] = chapters();
  const state = tick(tick(tick(empty(), third.id), first.id), second.id);
  const selection = getCurriculumSelection(state)!;

  assert.equal(chapterLabel(selection), "3 chapters");
  assert.deepEqual(toScope(selection), {
    subject_id: "science",
    chapters: [first, second, third].map((ch) => ({
      id: ch.id,
      topic_ids: [],
      custom_topics: [],
    })),
  });
  assert.match(
    mapVivaRequest("Asha", "Kore", selection, "en").topic,
    /: 3 chapters$/,
  );
});

test("a class handed over with the profile needs no request", async () => {
  const api = { getClassSubjects: vi.fn(), getSubject: vi.fn() };
  const catalog = createCatalog(api, () => null);
  catalog.setClass(9, "v1", classSubjects(9).subjects);

  await catalog.loadClass(9);

  assert.equal(api.getClassSubjects.mock.calls.length, 0);
  assert.ok(catalog.getSubjects(9).length > 0);
  await assert.rejects(catalog.loadClass(4), /Unsupported class/);
});

test("a subject is fetched once, shared by callers, and retried after a failure", async () => {
  const getSubject = vi
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockImplementation(async (level: number, id: string) =>
      subjectDetail(level, id),
    );
  const catalog = createCatalog(
    { getClassSubjects: async (level) => classSubjects(level), getSubject },
    () => null,
  );
  await assert.rejects(catalog.loadSubject(9, "science"), /Class not loaded/);
  await catalog.loadClass(9);

  await assert.rejects(catalog.loadSubject(9, "science"), /offline/);
  await Promise.all([
    catalog.loadSubject(9, "science"),
    catalog.loadSubject(9, "science"),
  ]);
  await catalog.loadSubject(9, "science");

  assert.equal(getSubject.mock.calls.length, 2);
  assert.ok(
    catalog.getTopics({
      classLevel: 9,
      subjectId: "science",
      chapterId: catalog.getChapters({ classLevel: 9, subjectId: "science" })[1]
        .id,
    }).length,
  );
});

test("chapters stay in the browser until the catalog version changes", async () => {
  const store = memoryStore();
  store.setItem("ambrace:catalog:old-version:9:science", "[]");
  store.setItem("unrelated", "kept");
  const getSubject = vi.fn(async (level: number, id: string) =>
    subjectDetail(level, id),
  );
  const api = {
    getClassSubjects: async (level: number) => classSubjects(level),
    getSubject,
  };

  const first = createCatalog(api, () => store);
  await first.loadClass(9);
  await first.loadSubject(9, "science");
  assert.deepEqual([...store.items.keys()].sort(), [
    `ambrace:catalog:${TEST_CATALOG_VERSION}:9:science`,
    "unrelated",
  ]);

  // A later visit: same version, nothing to download.
  const second = createCatalog(api, () => store);
  await second.loadClass(9);
  await second.loadSubject(9, "science");
  assert.equal(getSubject.mock.calls.length, 1);
  assert.deepEqual(
    second.getChapters({ classLevel: 9, subjectId: "science" }),
    first.getChapters({ classLevel: 9, subjectId: "science" }),
  );

  // New content: the profile brings a new version, so it is fetched again.
  const third = createCatalog(api, () => store);
  third.setClass(9, "next-version", classSubjects(9).subjects);
  await third.loadSubject(9, "science");
  assert.equal(getSubject.mock.calls.length, 2);
});

test("a browser that refuses storage still works", async () => {
  const broken = () => {
    throw new Error("blocked");
  };
  const catalog = createCatalog(
    {
      getClassSubjects: async (level) => classSubjects(level),
      getSubject: async (level, id) => subjectDetail(level, id),
    },
    () => ({
      length: 0,
      key: broken,
      getItem: broken,
      setItem: broken,
      removeItem: broken,
    }),
  );
  await catalog.loadClass(9);
  await catalog.loadSubject(9, "science");
  assert.ok(
    catalog.getChapters({ classLevel: 9, subjectId: "science" }).length,
  );
});
