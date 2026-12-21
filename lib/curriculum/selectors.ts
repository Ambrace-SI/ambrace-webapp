/**
 * The curriculum catalog, read from the backend and kept on the device.
 *
 * A class's subject list arrives with the student's profile. A subject's
 * chapters are fetched the first time it is opened and stored in the browser
 * under the catalog version, so they are fetched again only after new
 * content is released.
 */
import {
  getClassSubjects,
  getSubject,
  type SubjectOption,
} from "../api/curriculum";
import { CLASS_LEVELS } from "../../types/profile";
import type { CurriculumChapter, CurriculumSubject } from "./types";

type ClassCatalog = { version: string; subjects: CurriculumSubject[] };
type CatalogApi = {
  getClassSubjects: typeof getClassSubjects;
  getSubject: typeof getSubject;
};
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key"> & {
  readonly length: number;
};

const PREFIX = "ambrace:catalog:";
/** The only track the web app asks for; the backend refuses a topic outside it. */
const TRACK = "ncert";

const named = (entry: unknown): entry is { id: string; name: string } => {
  const { id, name } = (entry ?? {}) as { id?: unknown; name?: unknown };
  return typeof id === "string" && typeof name === "string";
};

/** What the browser kept can be cut short or edited: check before trusting it. */
const isChapterList = (value: unknown): value is CurriculumChapter[] =>
  Array.isArray(value) &&
  value.every((chapter: { topics?: unknown } | null) => {
    const topics = chapter?.topics;
    return named(chapter) && Array.isArray(topics) && topics.every(named);
  });
const subjectKey = (version: string, classLevel: number, subjectId: string) =>
  `${PREFIX}${version}:${classLevel}:${subjectId}`;

/** Private browsing and full storage must never stop a viva from starting. */
function browserStore(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function createCatalog(
  api: CatalogApi,
  store: () => Store | null = browserStore,
) {
  const classes = new Map<number, ClassCatalog>();
  const chapters = new Map<string, CurriculumChapter[]>();
  const pending = new Map<string, Promise<void>>();

  /** One request at a time per thing asked for; a failure can be retried. */
  function once(key: string, work: () => Promise<void>) {
    let request = pending.get(key);
    if (!request) {
      request = work().finally(() => pending.delete(key));
      pending.set(key, request);
    }
    return request;
  }

  function read(key: string): CurriculumChapter[] | null {
    try {
      const saved = store()?.getItem(key);
      const parsed: unknown = saved ? JSON.parse(saved) : null;
      return isChapterList(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  /** Keep what was fetched, and drop what an older catalog version left. */
  function write(version: string, key: string, value: CurriculumChapter[]) {
    try {
      const storage = store();
      if (!storage) return;
      const stale: string[] = [];
      for (let index = 0; index < storage.length; index++) {
        const name = storage.key(index);
        if (
          name?.startsWith(PREFIX) &&
          !name.startsWith(`${PREFIX}${version}:`)
        )
          stale.push(name);
      }
      stale.forEach((name) => storage.removeItem(name));
      storage.setItem(key, JSON.stringify(value));
    } catch {
      // The copy in memory is enough for this visit.
    }
  }

  function setClass(
    classLevel: number,
    version: string,
    subjects: readonly SubjectOption[],
  ) {
    if (classes.get(classLevel)?.version === version) return;
    classes.set(classLevel, {
      version,
      subjects: subjects.map(({ id, name, streams }) => ({
        id,
        name,
        streams,
      })),
    });
  }

  const loadedKey = (classLevel: number, subjectId: string) => {
    const version = classes.get(classLevel)?.version;
    return version ? subjectKey(version, classLevel, subjectId) : null;
  };

  return {
    /** The student's own class, as their profile brought it: no request. */
    setClass,
    /** A class nobody has handed us (a teacher's group): one small request. */
    loadClass(classLevel: number): Promise<void> {
      if (classes.has(classLevel)) return Promise.resolve();
      if (!CLASS_LEVELS.includes(classLevel))
        return Promise.reject(new Error("Unsupported class"));
      return once(`class:${classLevel}`, async () => {
        const fetched = await api.getClassSubjects(classLevel);
        setClass(classLevel, fetched.catalog_version, fetched.subjects);
      });
    },
    /** A subject's chapters: from memory, else this browser, else the server. */
    loadSubject(classLevel: number, subjectId: string): Promise<void> {
      const key = loadedKey(classLevel, subjectId);
      if (!key) return Promise.reject(new Error("Class not loaded"));
      if (chapters.has(key)) return Promise.resolve();
      const saved = read(key);
      if (saved) {
        chapters.set(key, saved);
        return Promise.resolve();
      }
      return once(key, async () => {
        const fetched = await api.getSubject(classLevel, subjectId);
        const list = fetched.subject.books.flatMap((book) =>
          book.chapters.map(({ id, name, topics }) => ({
            id,
            name,
            topics: topics
              .filter((topic) => topic.tracks.includes(TRACK))
              .map((topic) => ({ id: topic.id, name: topic.name })),
          })),
        );
        // Filed under the version the server answered with, so a release
        // between the profile and this request cannot mislabel it.
        const fetchedKey = subjectKey(
          fetched.catalog_version,
          classLevel,
          subjectId,
        );
        chapters.set(key, list);
        write(fetched.catalog_version, fetchedKey, list);
      });
    },
    getClassLevels: (): number[] => [...CLASS_LEVELS],
    getSubjects: (classLevel: number): readonly CurriculumSubject[] =>
      classes.get(classLevel)?.subjects ?? [],
    /** Empty until the subject has been loaded. */
    getChapters({
      classLevel,
      subjectId,
    }: {
      classLevel: number;
      subjectId: string;
    }): readonly CurriculumChapter[] {
      const key = loadedKey(classLevel, subjectId);
      return (key && chapters.get(key)) || [];
    },
    getTopics(path: {
      classLevel: number;
      subjectId: string;
      chapterId: string;
    }) {
      return (
        this.getChapters(path).find((ch) => ch.id === path.chapterId)?.topics ??
        []
      );
    },
  };
}

export type Catalog = ReturnType<typeof createCatalog>;

export const curriculum = createCatalog({ getClassSubjects, getSubject });
