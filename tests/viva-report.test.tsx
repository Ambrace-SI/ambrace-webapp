// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { ReportOutline, VivaReport } from "@/components/report/viva-report";
import { APIError } from "@/lib/api/axios";
import { MAX_ATTEMPTS } from "@/lib/hooks/use-viva-result";
import type { VivaFeedback, VivaSession } from "@/types/viva";
import { privateContentLeaks } from "./helpers/private-content";

// What the screen reports to analytics, recorded here instead of sent.
const analytics = vi.hoisted(() => ({ track: vi.fn() }));
vi.mock("@/lib/analytics/events", () => ({
  track: analytics.track,
  analyticsOn: () => true,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
  }: {
    href: string;
    children: React.ReactNode;
  }) => <a href={href}>{children}</a>,
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams("id=session-1"),
}));

const getVivaSession = vi.fn();
const requestFeedback = vi.fn();
vi.mock("@/lib/api/axios", async (original) => ({
  ...(await original<typeof import("@/lib/api/axios")>()),
  getVivaSession: (id: string) => getVivaSession(id),
  requestFeedback: (id: string) => requestFeedback(id),
}));

const FEEDBACK: VivaFeedback = {
  overview: "You explained what a cell is and named the nucleus on your own.",
  next_goal: "Explain one difference between plant and animal cells.",
  concepts: [
    {
      concept: "Parts of a cell",
      stage: "secure",
      support: "independent",
      evidence: "Named the nucleus unprompted.",
      turn_refs: ["T2"],
    },
    {
      concept: "Plant and animal cells",
      stage: "starting",
      support: "after_hint",
      evidence: "Said both have a cell wall.",
      turn_refs: ["T4"],
    },
    {
      concept: "Cell division",
      stage: null,
      support: "independent",
      evidence: "Not asked about.",
      turn_refs: [],
    },
  ],
  strengths: [
    { point: "You named the nucleus unprompted.", turn_refs: ["T2"] },
  ],
  areas_to_work_on: [
    {
      point: "Which cells have a cell wall is not secure yet.",
      misconception: "Animal cells have a cell wall.",
      turn_refs: ["T4"],
    },
  ],
  next_steps: [
    {
      action: "Draw both cells and label three differences.",
      how_to_check: "Cover your drawing and say the differences aloud.",
    },
  ],
  coverage_note: "One short session; cell division was not discussed.",
  evidence_status: "assessed",
  progress: { starting: 1, building: 0, secure: 1, extending: 0 },
  generator_id: "google_genai:gemini-3.5-flash-lite:prompt-v4",
};

const SESSION: VivaSession = {
  viva_session_id: "session-1",
  student_name: "Asha Rao",
  title: "Cell: The Building Block of Life",
  topic: "Cell: The Building Block of Life",
  class_level: "9",
  status: "completed",
  started_at: "2026-11-21T10:00:00Z",
  feedback: FEEDBACK,
};

const WAITING: VivaSession = { ...SESSION, feedback: null };

function renderReport() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <VivaReport />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  getVivaSession.mockReset();
  getVivaSession.mockResolvedValue(SESSION);
  requestFeedback.mockReset();
  analytics.track.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("a finished viva with its feedback", () => {
  test("is fetched by the id in the address", async () => {
    renderReport();

    await screen.findByRole("heading", { level: 1 });
    expect(getVivaSession).toHaveBeenCalledWith("session-1");
    // Written already: nothing is asked to write it again.
    expect(requestFeedback).not.toHaveBeenCalled();
  });

  test("leads with what it was about, how it went and the one next goal, with no score", async () => {
    renderReport();

    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(
      "Cell: The Building Block of Life",
    );
    expect(screen.getByText("Class 9 · 21 Nov 2026")).toBeTruthy();
    expect(screen.getByText(FEEDBACK.overview)).toBeTruthy();
    expect(screen.getByText("Your next goal")).toBeTruthy();
    expect(screen.getByText(FEEDBACK.next_goal)).toBeTruthy();
    expect(screen.queryByLabelText("Score")).toBeNull();
    expect(screen.queryByText(/\/\s?10/)).toBeNull();
  });

  test("then what went well, what is not secure, practice, where each idea stands and limits, in that order", async () => {
    renderReport();

    await screen.findByRole("heading", { level: 1 });
    expect(
      screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent),
    ).toEqual([
      "What went well",
      "Not secure yet",
      "Practise next",
      "Where you are on each idea",
      "What this viva could not show",
    ]);
  });

  test("the progress map places each idea on its stage and names what was not tested", async () => {
    renderReport();
    await screen.findByRole("heading", { level: 1 });

    // The path is spelled out once, then each idea is placed on it in words.
    expect(
      screen.getByText(/Starting out → Building → Got it → Going further/),
    ).toBeTruthy();
    const row = (concept: string) => screen.getByText(concept).closest("li")!;
    expect(within(row("Parts of a cell")).getByText("Got it")).toBeTruthy();
    expect(
      within(row("Plant and animal cells")).getByText("Starting out"),
    ).toBeTruthy();
    // Untested ideas get no stage row, only the note below.
    expect(screen.queryByText("Cell division")).toBeNull();
    expect(
      screen.getByText("Not really tested this time: Cell division"),
    ).toBeTruthy();
  });

  test("gaps name the idea to rethink, and practice says how to check it alone", async () => {
    renderReport();
    await screen.findByRole("heading", { level: 1 });

    expect(screen.getByText("You named the nucleus unprompted.")).toBeTruthy();
    expect(
      screen.getByText("Which cells have a cell wall is not secure yet."),
    ).toBeTruthy();
    expect(
      screen.getByText("The idea to rethink: Animal cells have a cell wall."),
    ).toBeTruthy();
    expect(
      screen.getByText("Draw both cells and label three differences."),
    ).toBeTruthy();
    expect(
      screen.getByText(
        "Check yourself: Cover your drawing and say the differences aloud.",
      ),
    ).toBeTruthy();
    expect(screen.getByText(FEEDBACK.coverage_note)).toBeTruthy();
  });

  test("empty lists say so", async () => {
    getVivaSession.mockResolvedValue({
      ...SESSION,
      feedback: { ...FEEDBACK, strengths: [], areas_to_work_on: [] },
    });
    renderReport();

    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByText("Nothing was singled out this time.")).toBeTruthy();
    expect(
      screen.getByText("Nothing stood out as a gap this time."),
    ).toBeTruthy();
  });

  test("too little to assess: the overview, goal and limits only", async () => {
    getVivaSession.mockResolvedValue({
      ...SESSION,
      feedback: {
        ...FEEDBACK,
        evidence_status: "insufficient_evidence",
        concepts: [],
        strengths: [],
        areas_to_work_on: [],
        next_steps: [],
        progress: { starting: 0, building: 0, secure: 0, extending: 0 },
      },
    });
    renderReport();

    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByText(FEEDBACK.overview)).toBeTruthy();
    expect(screen.getByText(FEEDBACK.next_goal)).toBeTruthy();
    expect(screen.queryByText("Where you are on each idea")).toBeNull();
    expect(screen.queryByText("What went well")).toBeNull();
    expect(screen.queryByText("Not secure yet")).toBeNull();
    expect(screen.queryByText("Practise next")).toBeNull();
    expect(screen.getByText("What this viva could not show")).toBeTruthy();
  });

  test("offers another viva and the way home", async () => {
    renderReport();

    expect(
      (
        await screen.findByRole("link", { name: "Start another viva" })
      ).getAttribute("href"),
    ).toBe("/");
    expect(
      screen.getByRole("link", { name: "Home" }).getAttribute("href"),
    ).toBe("/");
  });
});

describe("feedback that is not written yet", () => {
  test("says it is being prepared while the server writes it", async () => {
    getVivaSession.mockResolvedValue(WAITING);
    requestFeedback.mockReturnValue(new Promise(() => undefined));
    renderReport();

    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(
      "Reading back through your viva",
    );
    expect(screen.getByText("Preparing your feedback")).toBeTruthy();
    expect(screen.getByRole("main").getAttribute("aria-busy")).toBe("true");
    expect(requestFeedback).toHaveBeenCalledWith("session-1");
  });

  test("shows the feedback as soon as it is written", async () => {
    getVivaSession.mockResolvedValue(WAITING);
    requestFeedback.mockResolvedValue({ status: "ready", feedback: FEEDBACK });
    renderReport();

    expect(await screen.findByText(FEEDBACK.next_goal)).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Cell: The Building Block of Life",
    );
  });

  test("a viva with nothing to write from says there is no report", async () => {
    getVivaSession.mockResolvedValue(WAITING);
    requestFeedback.mockRejectedValue(new APIError("No transcript", 409));
    renderReport();

    expect(
      (
        await screen.findByRole("heading", {
          name: "There's no report for this viva",
        })
      ).textContent,
    ).toBeTruthy();
    expect(requestFeedback).toHaveBeenCalledTimes(1);
  });

  test("after every attempt fails, says nothing is lost and can try again", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    getVivaSession.mockResolvedValue(WAITING);
    requestFeedback.mockRejectedValue(new APIError("Unavailable", 503));
    renderReport();

    await screen.findByText("Preparing your feedback");
    await vi.advanceTimersByTimeAsync(120_000);
    expect(
      await screen.findByRole("heading", {
        name: "We couldn't prepare your feedback yet",
      }),
    ).toBeTruthy();
    expect(requestFeedback).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(analytics.track).toHaveBeenCalledWith("feedback_failed", {
      viva_session_id: "session-1",
      attempts: MAX_ATTEMPTS,
    });

    requestFeedback.mockReset();
    requestFeedback.mockResolvedValue({ status: "ready", feedback: FEEDBACK });
    await userEvent
      .setup({ advanceTimers: vi.advanceTimersByTime })
      .click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByText(FEEDBACK.next_goal)).toBeTruthy();
  });
});

describe("when there is nothing to show", () => {
  test("an outline holds the page's shape while it loads", () => {
    getVivaSession.mockReturnValue(new Promise(() => undefined));
    renderReport();

    expect(screen.getByRole("status").textContent).toBe("Loading your report");
    expect(screen.getByRole("main").getAttribute("aria-busy")).toBe("true");
  });

  test("the outline can stand alone, for the moment before the address is known", () => {
    render(<ReportOutline />);

    expect(screen.getByRole("status").textContent).toBe("Loading your report");
  });

  test("a viva that ended before it was concluded has no report, and says what to do", async () => {
    getVivaSession.mockResolvedValue({
      ...SESSION,
      status: "abandoned",
      feedback: null,
    });
    renderReport();

    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe(
      "There's no report for this viva",
    );
    expect(
      screen.getByRole("link", { name: "Start another viva" }),
    ).toBeTruthy();
    expect(requestFeedback).not.toHaveBeenCalled();
  });

  test.each([404, 403, 422])(
    "someone else's, a missing or a mistyped report (%s) is not offered a retry",
    async (status) => {
      getVivaSession.mockRejectedValue(new APIError("Not found", status));
      renderReport();

      expect(
        (await screen.findByRole("heading", { level: 1 })).textContent,
      ).toBe("We can't find that report");
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(screen.getByRole("link", { name: "Home" })).toBeTruthy();
    },
  );

  test("a failed load can be tried again", async () => {
    getVivaSession.mockRejectedValueOnce(new APIError("Network Error"));
    renderReport();

    await userEvent
      .setup()
      .click(await screen.findByRole("button", { name: "Try again" }));

    await waitFor(() =>
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
        "Cell: The Building Block of Life",
      ),
    );
  });
});

describe("what analytics is told", () => {
  test("a report that was read: stage counts and list sizes, none of the words", async () => {
    renderReport();
    await screen.findByRole("heading", { level: 1 });

    await waitFor(() =>
      expect(analytics.track.mock.calls).toEqual([
        [
          "report_viewed",
          {
            viva_session_id: "session-1",
            class_level: "9",
            evidence_status: "assessed",
            starting: 1,
            building: 0,
            secure: 1,
            extending: 0,
            strengths: 1,
            areas_to_work_on: 1,
          },
        ],
      ]),
    );
  });

  test("a viva that ended before it was concluded", async () => {
    getVivaSession.mockResolvedValue({
      ...SESSION,
      status: "abandoned",
      feedback: null,
    });
    renderReport();
    await screen.findByText("There's no report for this viva");

    await waitFor(() =>
      expect(analytics.track.mock.calls).toEqual([
        ["report_empty", { viva_session_id: "session-1" }],
      ]),
    );
  });

  test("a report that could not be loaded is not a report viewed", async () => {
    getVivaSession.mockRejectedValue(new APIError("gone", 404));
    renderReport();
    await screen.findByText("We can't find that report");

    expect(analytics.track).not.toHaveBeenCalled();
  });
});

test("a recording of the report shows none of what was written about the student", async () => {
  renderReport();
  await screen.findByRole("heading", { level: 1 });

  expect(
    privateContentLeaks(document.body, [
      FEEDBACK.overview,
      FEEDBACK.next_goal,
      "Parts of a cell",
      "Cell division",
      "You named the nucleus unprompted.",
      "Animal cells have a cell wall.",
      "Draw both cells and label three differences.",
      "Cover your drawing and say the differences aloud.",
      FEEDBACK.coverage_note,
    ]),
  ).toEqual([]);
});

describe("asking how it went", () => {
  test("a report ends by asking about the session, above the way on", async () => {
    renderReport();
    await screen.findByRole("heading", { level: 1 });

    const question = screen.getByText("How was the session?");
    const startAnother = screen.getByRole("link", {
      name: "Start another viva",
    });
    expect(
      question.compareDocumentPosition(startAnother) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test("an answer is sent with this viva's ID and whether there was enough to assess", async () => {
    renderReport();
    await screen.findByRole("heading", { level: 1 });
    analytics.track.mockClear();

    await userEvent.setup().click(screen.getByRole("button", { name: "Good" }));

    expect(analytics.track.mock.calls).toEqual([
      [
        "viva_feedback_given",
        {
          viva_session_id: "session-1",
          about: "session",
          rating: "good",
          evidence_status: "assessed",
        },
      ],
    ]);
  });

  test("a viva with no report is not asked about", async () => {
    getVivaSession.mockResolvedValue({
      ...SESSION,
      status: "abandoned",
      feedback: null,
    });
    renderReport();
    await screen.findByText("There's no report for this viva");

    expect(screen.queryByText("How was the session?")).toBeNull();
  });
});
