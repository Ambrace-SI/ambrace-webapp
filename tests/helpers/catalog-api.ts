/**
 * The curriculum API, answered from a small catalog kept here, so screens are
 * tested against real subject and chapter names without a server. A subject
 * with no chapters is left out, as the backend leaves it out.
 */
import { vi } from "vitest";

import type { ClassSubjects } from "../../lib/api/curriculum";
import type { CurriculumChapter } from "../../lib/curriculum/types";

export const TEST_CATALOG_VERSION = "test-v1";

type Subject = { id: string; name: string; chapters: CurriculumChapter[] };

const CATALOG: Record<number, Subject[]> = {
  "7": [
    {
      id: "mathematics",
      name: "Mathematics",
      chapters: [
        {
          id: "ch-01-large-numbers-around-us",
          name: "Large Numbers Around Us",
          topics: [
            {
              id: "place-value",
              name: "Place value",
            },
            {
              id: "reading-large-numbers",
              name: "Reading large numbers",
            },
            {
              id: "estimation",
              name: "Estimation",
            },
          ],
        },
        {
          id: "ch-02-arithmetic-expressions",
          name: "Arithmetic Expressions",
          topics: [
            {
              id: "order-of-operations",
              name: "Order of operations",
            },
            {
              id: "brackets",
              name: "Brackets",
            },
            {
              id: "simplifying-expressions",
              name: "Simplifying expressions",
            },
          ],
        },
        {
          id: "ch-03-a-peek-beyond-the-point",
          name: "A Peek Beyond the Point",
          topics: [
            {
              id: "place-value-in-decimals",
              name: "Place value in decimals",
            },
            {
              id: "comparing-decimals",
              name: "Comparing decimals",
            },
            {
              id: "adding-decimals",
              name: "Adding decimals",
            },
          ],
        },
        {
          id: "ch-04-expressions-using-letter-numbers",
          name: "Expressions using Letter-Numbers",
          topics: [
            {
              id: "variables",
              name: "Variables",
            },
            {
              id: "algebraic-expressions",
              name: "Algebraic expressions",
            },
            {
              id: "substitution",
              name: "Substitution",
            },
          ],
        },
        {
          id: "ch-05-parallel-and-intersecting-lines",
          name: "Parallel and Intersecting Lines",
          topics: [
            {
              id: "parallel-lines",
              name: "Parallel lines",
            },
            {
              id: "transversals",
              name: "Transversals",
            },
            {
              id: "angle-relationships",
              name: "Angle relationships",
            },
          ],
        },
        {
          id: "ch-06-number-play",
          name: "Number Play",
          topics: [
            {
              id: "number-patterns",
              name: "Number patterns",
            },
            {
              id: "factors-and-multiples",
              name: "Factors and multiples",
            },
            {
              id: "divisibility",
              name: "Divisibility",
            },
          ],
        },
      ],
    },
    {
      id: "science",
      name: "Science",
      chapters: [
        {
          id: "ch-01-the-ever-evolving-world-of-science",
          name: "The Ever-Evolving World of Science",
          topics: [
            {
              id: "scientific-discoveries",
              name: "Scientific discoveries",
            },
            {
              id: "observation",
              name: "Observation",
            },
            {
              id: "testing-ideas",
              name: "Testing ideas",
            },
          ],
        },
        {
          id: "ch-02-exploring-substances-acidic-basic-and-neutral",
          name: "Exploring Substances: Acidic, Basic, and Neutral",
          topics: [
            {
              id: "acids-and-bases",
              name: "Acids and bases",
            },
            {
              id: "indicators",
              name: "Indicators",
            },
            {
              id: "neutralisation",
              name: "Neutralisation",
            },
          ],
        },
        {
          id: "ch-03-electricity-circuits-and-their-components",
          name: "Electricity: Circuits and their Components",
          topics: [
            {
              id: "electric-circuits",
              name: "Electric circuits",
            },
            {
              id: "conductors-and-insulators",
              name: "Conductors and insulators",
            },
            {
              id: "cells-and-switches",
              name: "Cells and switches",
            },
          ],
        },
        {
          id: "ch-04-the-world-of-metals-and-non-metals",
          name: "The World of Metals and Non-metals",
          topics: [
            {
              id: "properties-of-metals",
              name: "Properties of metals",
            },
            {
              id: "properties-of-non-metals",
              name: "Properties of non-metals",
            },
            {
              id: "uses-of-metals",
              name: "Uses of metals",
            },
          ],
        },
        {
          id: "ch-05-changes-around-us-physical-and-chemical",
          name: "Changes Around Us: Physical and Chemical",
          topics: [
            {
              id: "physical-changes",
              name: "Physical changes",
            },
            {
              id: "chemical-changes",
              name: "Chemical changes",
            },
            {
              id: "rusting",
              name: "Rusting",
            },
          ],
        },
        {
          id: "ch-06-adolescence-a-stage-of-growth-and-change",
          name: "Adolescence: A Stage of Growth and Change",
          topics: [
            {
              id: "puberty",
              name: "Puberty",
            },
            {
              id: "hormones",
              name: "Hormones",
            },
            {
              id: "healthy-habits",
              name: "Healthy habits",
            },
          ],
        },
      ],
    },
  ],
  "9": [
    {
      id: "mathematics",
      name: "Mathematics",
      chapters: [
        {
          id: "ch-01-coordinate-geometry",
          name: "Coordinate Geometry",
          topics: [
            {
              id: "cartesian-plane",
              name: "Cartesian plane",
            },
            {
              id: "distance-formula",
              name: "Distance formula",
            },
            {
              id: "section-formula",
              name: "Section formula",
            },
          ],
        },
        {
          id: "ch-02-introduction-to-polynomials",
          name: "Introduction to Polynomials",
          topics: [
            {
              id: "algebraic-expressions",
              name: "Algebraic expressions",
            },
            {
              id: "definition-and-degree-of-a-polynomial",
              name: "Definition and degree of a polynomial",
            },
            {
              id: "linear-polynomials-and-applications",
              name: "Linear polynomials and applications",
            },
            {
              id: "linear-growth-and-decay",
              name: "Linear growth and decay",
            },
          ],
        },
        {
          id: "ch-03-number-systems",
          name: "Number Systems",
          topics: [
            {
              id: "rational-and-irrational-numbers",
              name: "Rational and irrational numbers",
            },
            {
              id: "real-numbers",
              name: "Real numbers",
            },
            {
              id: "number-line",
              name: "Number line",
            },
          ],
        },
        {
          id: "ch-04-exploring-algebraic-identities",
          name: "Exploring Algebraic Identities",
          topics: [
            {
              id: "revisiting-algebraic-identities",
              name: "Revisiting algebraic identities",
            },
            {
              id: "visualising-identities-using-geometric-models",
              name: "Visualising identities using geometric models",
            },
            {
              id: "factorisation-using-identities",
              name: "Factorisation using identities",
            },
            {
              id: "more-identities-and-applications",
              name: "More identities and applications",
            },
          ],
        },
        {
          id: "ch-05-circles",
          name: "Circles",
          topics: [
            {
              id: "tangents",
              name: "Tangents",
            },
            {
              id: "angles-in-circles",
              name: "Angles in circles",
            },
            {
              id: "chords",
              name: "Chords",
            },
          ],
        },
        {
          id: "ch-06-mensuration-area-and-perimeter",
          name: "Mensuration: Area and Perimeter",
          topics: [
            {
              id: "perimeter-of-shapes",
              name: "Perimeter of shapes",
            },
            {
              id: "circumference-and-pi",
              name: "Circumference and pi",
            },
            {
              id: "arc-length",
              name: "Arc length",
            },
            {
              id: "areas-of-rectangles-parallelograms-and-triangles",
              name: "Areas of rectangles, parallelograms and triangles",
            },
          ],
        },
      ],
    },
    {
      id: "science",
      name: "Science",
      chapters: [
        {
          id: "ch-01-exploration-entering-the-world-of-secondary-science",
          name: "Exploration: Entering the World of Secondary Science",
          topics: [
            {
              id: "scientific-method",
              name: "Scientific method",
            },
            {
              id: "experiments",
              name: "Experiments",
            },
            {
              id: "evidence",
              name: "Evidence",
            },
          ],
        },
        {
          id: "ch-02-cell-the-building-block-of-life",
          name: "Cell: The Building Block of Life",
          topics: [
            {
              id: "cell-membrane",
              name: "Cell membrane",
            },
            {
              id: "nucleus",
              name: "Nucleus",
            },
            {
              id: "cell-organelles",
              name: "Cell organelles",
            },
            {
              id: "plant-and-animal-cells",
              name: "Plant and animal cells",
            },
          ],
        },
        {
          id: "ch-03-tissues-in-action",
          name: "Tissues in Action",
          topics: [
            {
              id: "plant-tissues",
              name: "Plant tissues",
            },
            {
              id: "animal-tissues",
              name: "Animal tissues",
            },
            {
              id: "functions-of-tissues",
              name: "Functions of tissues",
            },
          ],
        },
        {
          id: "ch-04-describing-motion-around-us",
          name: "Describing Motion Around Us",
          topics: [
            {
              id: "speed-and-velocity",
              name: "Speed and velocity",
            },
            {
              id: "acceleration",
              name: "Acceleration",
            },
            {
              id: "distance-time-graphs",
              name: "Distance-time graphs",
            },
          ],
        },
        {
          id: "ch-05-exploring-mixtures-and-their-separation",
          name: "Exploring Mixtures and their Separation",
          topics: [
            {
              id: "solutions",
              name: "Solutions",
            },
            {
              id: "mixtures",
              name: "Mixtures",
            },
            {
              id: "separation-methods",
              name: "Separation methods",
            },
          ],
        },
        {
          id: "ch-06-how-forces-affect-motion",
          name: "How Forces Affect Motion",
          topics: [
            {
              id: "newton-s-laws",
              name: "Newton's laws",
            },
            {
              id: "inertia",
              name: "Inertia",
            },
            {
              id: "momentum",
              name: "Momentum",
            },
          ],
        },
      ],
    },
    {
      id: "interdisciplinary-area",
      name: "Interdisciplinary Area",
      chapters: [],
    },
  ],
};

const subjectsOf = (classLevel: number) =>
  (CATALOG[classLevel] ?? []).filter((subject) => subject.chapters.length);

export function classSubjects(classLevel: number): ClassSubjects {
  return {
    catalog_version: TEST_CATALOG_VERSION,
    subjects: subjectsOf(classLevel).map(({ id, name }) => ({
      id,
      name,
      streams: [],
    })),
  };
}

export function chaptersOf(
  classLevel: number,
  subjectId: string,
): CurriculumChapter[] {
  const subject = subjectsOf(classLevel).find((s) => s.id === subjectId);
  if (!subject) throw new Error("Subject not found");
  return subject.chapters;
}

/** Drop-in for `@/lib/api/curriculum` in `vi.mock`. */
export const getClassSubjects = vi.fn(async (classLevel: number) =>
  classSubjects(classLevel),
);
export const getChapters = vi.fn(
  async (_version: string, classLevel: number, subjectId: string) =>
    chaptersOf(classLevel, subjectId),
);
