import api from "@/lib/api/axios";
import type {
  CurriculumChapter,
  CurriculumSubject,
} from "@/lib/curriculum/types";

/** The subjects of one class, and the version of the catalog they come from. */
export type ClassSubjects = {
  catalog_version: string;
  subjects: CurriculumSubject[];
};

const BASE = "/api/v1/curriculum";

/**
 * The subjects of one class. A student's arrive with their profile, so only
 * a teacher, whose classes belong to their groups, asks for this.
 */
export async function getClassSubjects(
  classLevel: number,
): Promise<ClassSubjects> {
  return (await api.get<ClassSubjects>(`${BASE}/classes/${classLevel}`)).data;
}

/**
 * One subject's chapters and topics. The address carries the catalog version,
 * so the browser keeps the answer and asks again only after a content release.
 */
export async function getChapters(
  version: string,
  classLevel: number,
  subjectId: string,
): Promise<CurriculumChapter[]> {
  const response = await api.get<{ chapters: CurriculumChapter[] }>(
    `${BASE}/${version}/classes/${classLevel}/subjects/${subjectId}`,
  );
  return response.data.chapters;
}
