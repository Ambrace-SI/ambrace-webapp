"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { getChapters, getClassSubjects } from "@/lib/api/curriculum";
import {
  getCurriculumSelection,
  getSelectionView,
  initialSelection,
  selectionReducer,
  type Catalog,
  type SelectionAction,
} from "@/lib/curriculum/selection";
import { ME_KEY } from "@/lib/hooks/use-me";
import type { Me } from "@/types/profile";

const CURRICULUM_KEY = ["curriculum"] as const;

type Loaded = { data: unknown; isError: boolean; isFetching: boolean };

const stateOf = (query: Loaded) =>
  query.data
    ? "ready"
    : query.isError && !query.isFetching
      ? "failed"
      : "loading";

/**
 * Everything the setup screen needs to choose what a viva is about.
 *
 * The class is not a choice here: it comes from the student's profile (or a
 * teacher's group), and it decides which subjects exist. A student's subject
 * list arrived with their profile and is passed in as `known`, so listing
 * subjects costs no request; a teacher's class is fetched. A subject's
 * chapters are fetched when it is opened. Their address carries the catalog
 * version, so the browser keeps them until new content is released.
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
  const queryClient = useQueryClient();
  const [selection, setSelection] = useState({
    ...initialSelection,
    classLevel,
  });

  const classQuery = useQuery({
    queryKey: [...CURRICULUM_KEY, "class", classLevel],
    queryFn: () => getClassSubjects(classLevel),
    enabled: !known,
  });
  const listed = known ?? classQuery.data;
  const version = listed?.catalog_version;

  const subjectId = selection.subjectId;
  const chaptersQuery = useQuery({
    queryKey: [...CURRICULUM_KEY, version, classLevel, subjectId],
    queryFn: () => getChapters(version!, classLevel, subjectId),
    enabled: Boolean(version && subjectId),
    // One version of a subject never changes.
    staleTime: Infinity,
  });

  const catalog: Catalog = {
    subjects: listed?.subjects ?? [],
    chapters: chaptersQuery.data ?? [],
  };
  const chaptersState = subjectId ? stateOf(chaptersQuery) : "idle";
  const view = getSelectionView(selection, catalog);
  const mine = view.subjects.filter((subject) =>
    subjectIds.includes(subject.id),
  );

  return {
    /** The class's subject list only: one subject failing leaves the rest usable. */
    catalog: known ? "ready" : stateOf(classQuery),
    /** Whether the chosen subject's chapters are still on their way. */
    chaptersLoading: chaptersState === "loading",
    chaptersFailed: chaptersState === "failed",
    /** Asks again, with the profile first: it brings the current version. */
    retryCatalog: () => {
      void queryClient.invalidateQueries({ queryKey: ME_KEY });
      void queryClient.invalidateQueries({ queryKey: CURRICULUM_KEY });
    },
    selection,
    select: (action: SelectionAction) =>
      setSelection((state) =>
        selectionReducer(state, action, catalog.chapters),
      ),
    subjects: mine.length ? mine : view.subjects,
    subject: view.subject,
    chapters: view.chapters,
    chapter: view.selectedChapters[0],
    chosen: selection.chapters[0],
    /** The finished choice, or null until a subject and a chapter are picked. */
    resolved: getCurriculumSelection(selection, catalog),
  };
}

export type VivaSetup = ReturnType<typeof useVivaSetup>;
