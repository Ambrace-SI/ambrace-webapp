/**
 * The curriculum API, answered from the source catalog in data/curriculum,
 * so screens are tested against real subjects and chapters without a server.
 * A subject with no chapters is left out, as the backend leaves it out.
 */
import source from "../../data/curriculum/ncert-cbse-2026-27.json";
import type { ClassSubjects, SubjectDetail } from "../../lib/api/curriculum";

export const TEST_CATALOG_VERSION = "test-v1";

type SourceSubject = {
  id: string;
  name: string;
  chapters: {
    id: string;
    name: string;
    topics: { id: string; name: string }[];
  }[];
};

function subjectsOf(classLevel: number): SourceSubject[] {
  const grade = (
    source.classes as { classLevel: number; subjects: SourceSubject[] }[]
  ).find((entry) => entry.classLevel === classLevel);
  return (grade?.subjects ?? []).filter((subject) => subject.chapters.length);
}

export function classSubjects(classLevel: number): ClassSubjects {
  return {
    catalog_version: TEST_CATALOG_VERSION,
    class_level: classLevel,
    subjects: subjectsOf(classLevel).map(({ id, name }) => ({
      id,
      name,
      streams: [],
    })),
  };
}

export function subjectDetail(
  classLevel: number,
  subjectId: string,
): SubjectDetail {
  const subject = subjectsOf(classLevel).find((s) => s.id === subjectId);
  if (!subject) throw new Error("Subject not found");
  return {
    catalog_version: TEST_CATALOG_VERSION,
    class_level: classLevel,
    subject: {
      id: subject.id,
      name: subject.name,
      streams: [],
      books: [
        {
          id: "main",
          name: subject.name,
          chapters: subject.chapters.map((chapter, index) => ({
            id: chapter.id,
            name: chapter.name,
            number: index + 1,
            topics: chapter.topics.map(({ id, name }) => ({
              id,
              name,
              tracks: ["ncert"],
            })),
          })),
        },
      ],
    },
  };
}

/** Drop-in for `@/lib/api/curriculum` in `vi.mock`. */
export const getClassSubjects = async (classLevel: number) =>
  classSubjects(classLevel);
export const getSubject = async (classLevel: number, subjectId: string) =>
  subjectDetail(classLevel, subjectId);
