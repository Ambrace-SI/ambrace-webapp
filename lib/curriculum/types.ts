/** A suggested catalog topic; students can also supply their own session topics. */
export interface CurriculumTopic {
  id: string;
  name: string;
}
/** One catalog chapter; an empty topics list still allows entire-chapter assessment. */
export interface CurriculumChapter {
  id: string;
  name: string;
  topics: readonly CurriculumTopic[];
}
/** A subject of one class. Its chapters are fetched when it is first opened. */
export interface CurriculumSubject {
  id: string;
  name: string;
  /** Which of science, commerce and humanities take it; empty below Class 11. */
  streams: readonly string[];
}
/**
 * What a viva covers, with names, as the backend stores and returns it.
 * One chapter may carry topics; several chapters are always whole chapters.
 * The webapp builds one from the catalog to show the choice and sends only
 * its IDs (see toScope): the backend supplies every name itself.
 */
export interface CurriculumSelection {
  /** Set by the backend on what it stores; absent on a choice not yet sent. */
  catalog_id?: string;
  catalog_version?: string;
  class_level: number;
  subject_id: string;
  subject_name: string;
  chapters: {
    id: string;
    name: string;
    topics: { id: string; name: string }[];
  }[];
}
/** The request shape: catalog IDs only, plus the student's own topics. */
export interface CurriculumScope {
  subject_id: string;
  chapters: { id: string; topic_ids: string[]; custom_topics: string[] }[];
}
