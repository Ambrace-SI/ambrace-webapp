import api from "@/lib/api/axios";

/** A subject as the class list names it. Streams are for Classes 11 and 12. */
export type SubjectOption = { id: string; name: string; streams: string[] };

export type ClassSubjects = {
  catalog_version: string;
  class_level: number;
  subjects: SubjectOption[];
};

export type SubjectDetail = {
  catalog_version: string;
  class_level: number;
  subject: SubjectOption & {
    books: {
      id: string;
      name: string;
      chapters: {
        id: string;
        name: string;
        number: number;
        topics: { id: string; name: string; tracks: string[] }[];
      }[];
    }[];
  };
};

const BASE = "/api/v1/curriculum/classes";

/**
 * The subjects of one class. A student's arrive with their profile, so only
 * a teacher, whose classes belong to their groups, asks for this.
 */
export async function getClassSubjects(
  classLevel: number,
): Promise<ClassSubjects> {
  return (await api.get<ClassSubjects>(`${BASE}/${classLevel}`)).data;
}

/** One subject's chapters and topics. */
export async function getSubject(
  classLevel: number,
  subjectId: string,
): Promise<SubjectDetail> {
  const response = await api.get<SubjectDetail>(
    `${BASE}/${classLevel}/subjects/${subjectId}`,
  );
  return response.data;
}
