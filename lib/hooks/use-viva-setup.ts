"use client";

import { useEffect, useReducer, useState } from "react";

import {
  getCurriculumSelection,
  getSelectionView,
  initialSelection,
  selectionReducer,
} from "@/lib/curriculum/selection";
import { curriculum } from "@/lib/curriculum/selectors";
import type { Me } from "@/types/profile";

type Load = { key: string; failed: boolean };
type LoadState = "loading" | "ready" | "failed";

const stateOf = (load: Load | null, key: string): LoadState =>
  load?.key !== key ? "loading" : load.failed ? "failed" : "ready";

/**
 * Everything the setup screen needs to choose what a viva is about.
 *
 * The class is not a choice here: it comes from the student's profile (or a
 * teacher's group), and it decides which subjects exist. A student's subject
 * list arrived with their profile and is passed in as `known`, so listing
 * subjects costs no request; a teacher's class is fetched. A subject's
 * chapters are fetched when it is first opened, then kept in the browser.
 *
 * `subjectIds` are the subjects a student said they study. They only narrow
 * what is offered, and an empty or stale list offers everything.
 */
export function useVivaSetup(
  classLevel: number,
  {
    known,
    subjectIds = [],
  }: { known?: Me["curriculum"]; subjectIds?: readonly string[] } = {},
) {
  const [selection, select] = useReducer(
    selectionReducer,
    classLevel,
    (level) => ({ ...initialSelection, classLevel: level }),
  );
  const [attempt, setAttempt] = useState(0);
  const [classLoad, setClassLoad] = useState<Load | null>(null);
  const [subjectLoad, setSubjectLoad] = useState<Load | null>(null);

  // The version is part of the key: after a content release the profile
  // brings a new one, and the open subject's chapters are fetched again.
  const classKey = `${classLevel}:${known?.catalog_version ?? ""}:${attempt}`;
  useEffect(() => {
    let cancelled = false;
    if (known)
      curriculum.setClass(classLevel, known.catalog_version, known.subjects);
    curriculum
      .loadClass(classLevel)
      .then(() => !cancelled && setClassLoad({ key: classKey, failed: false }))
      .catch(() => !cancelled && setClassLoad({ key: classKey, failed: true }));
    return () => {
      cancelled = true;
    };
  }, [classLevel, classKey, known]);
  const catalog = stateOf(classLoad, classKey);

  // A subject's chapters are a separate download, fetched when it is opened.
  const subjectId = selection.subjectId;
  const subjectKey = `${classKey}:${subjectId}`;
  useEffect(() => {
    if (catalog !== "ready" || !subjectId) return;
    let cancelled = false;
    curriculum
      .loadSubject(classLevel, subjectId)
      .then(
        () => !cancelled && setSubjectLoad({ key: subjectKey, failed: false }),
      )
      .catch(
        () => !cancelled && setSubjectLoad({ key: subjectKey, failed: true }),
      );
    return () => {
      cancelled = true;
    };
  }, [catalog, classLevel, subjectId, subjectKey]);
  const chaptersState: LoadState | "idle" = !subjectId
    ? "idle"
    : stateOf(subjectLoad, subjectKey);

  const view = getSelectionView(selection);
  const mine = view.subjects.filter((subject) =>
    subjectIds.includes(subject.id),
  );

  return {
    catalog: chaptersState === "failed" ? ("failed" as const) : catalog,
    /** Whether the chosen subject's chapters are still on their way. */
    chaptersLoading: chaptersState === "loading",
    chaptersFailed: chaptersState === "failed",
    retryCatalog: () => setAttempt((current) => current + 1),
    selection,
    select,
    subjects: mine.length ? mine : view.subjects,
    subject: view.subject,
    chapters: view.chapters,
    /** Every ticked chapter, in book order. */
    chosenChapters: view.selectedChapters,
    /** The chapter, when exactly one is ticked: only then can topics narrow it. */
    chapter:
      view.selectedChapters.length === 1 ? view.selectedChapters[0] : undefined,
    chosen: selection.chapters.length === 1 ? selection.chapters[0] : undefined,
    /** The finished choice, or null until a subject and a chapter are picked. */
    resolved:
      catalog === "ready" && chaptersState === "ready"
        ? getCurriculumSelection(selection)
        : null,
  };
}

export type VivaSetup = ReturnType<typeof useVivaSetup>;
