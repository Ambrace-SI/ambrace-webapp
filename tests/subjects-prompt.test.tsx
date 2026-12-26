// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import {
  SUBJECTS_ASKED_KEY,
  SubjectsPrompt,
} from "@/components/app/subjects-prompt";
import type { Me, ProfileUpdate } from "@/types/profile";

const saveProfile = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/me", () => ({
  getMe: () => new Promise(() => undefined),
  saveProfile,
}));

/** A Class 11 student who has never said which subjects they study. */
const STUDENT: Me = {
  user_id: "user-1",
  onboarding_complete: true,
  profile: {
    name: "Asha Rao",
    phone_number: "+919876543210",
    account_type: "student",
    class_level: 11,
    board: "CBSE",
    school_name: null,
    school_address: null,
    preferred_language: "en",
    subject_ids: [],
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-01T10:00:00Z",
  },
  curriculum: {
    catalog_version: "v1",
    subjects: [
      { id: "physics", name: "Physics", streams: ["science"] },
      { id: "accountancy", name: "Accountancy", streams: ["commerce"] },
      {
        id: "english-core",
        name: "English Core",
        streams: ["science", "commerce", "humanities"],
      },
    ],
  },
};

function renderPrompt(me: Me) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  client.setQueryData(["me"], me);
  render(
    <QueryClientProvider client={client}>
      <SubjectsPrompt />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const prompt = () =>
  screen.queryByRole("dialog", { name: "Choose your subjects" });
const names = () =>
  screen.getAllByRole("checkbox").map((box) => box.parentElement?.textContent);

beforeEach(() => {
  localStorage.clear();
  saveProfile.mockReset();
  saveProfile.mockImplementation(async (request: ProfileUpdate) => ({
    ...STUDENT,
    profile: { ...STUDENT.profile!, ...request },
  }));
});
afterEach(cleanup);

test("a student with no subjects is asked, and saving sends only their ticks", async () => {
  const user = renderPrompt(STUDENT);

  expect(prompt()).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: "Save" }) as HTMLButtonElement)
      .disabled,
  ).toBe(true);
  // Ticked in any order, sent in the catalog's.
  await user.click(screen.getByRole("checkbox", { name: "English Core" }));
  await user.click(screen.getByRole("checkbox", { name: "Physics" }));
  await user.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(prompt()).toBeNull());
  expect(saveProfile).toHaveBeenCalledTimes(1);
  expect(saveProfile.mock.calls[0][0]).toMatchObject({
    name: "Asha Rao",
    class_level: 11,
    subject_ids: ["physics", "english-core"],
  });
  // The language may have been changed on the phone since this page loaded.
  expect(saveProfile.mock.calls[0][0]).not.toHaveProperty("preferred_language");
  expect(localStorage.getItem(SUBJECTS_ASKED_KEY)).not.toBeNull();
});

test("it waits while Settings is open, so two windows never stack", async () => {
  window.history.replaceState(null, "", "#settings/profile");
  renderPrompt(STUDENT);
  expect(prompt()).toBeNull();

  window.history.replaceState(null, "", "/");
  window.dispatchEvent(new HashChangeEvent("hashchange"));
  await waitFor(() => expect(prompt()).toBeTruthy());
});

test("skipping saves nothing and it is not asked again on this browser", async () => {
  const user = renderPrompt(STUDENT);

  await user.click(
    screen.getByRole("button", { name: "Skip, show every subject" }),
  );

  expect(prompt()).toBeNull();
  expect(saveProfile).not.toHaveBeenCalled();

  cleanup();
  renderPrompt(STUDENT);
  expect(prompt()).toBeNull();
});

test("a stream narrows the list but keeps what is already ticked", async () => {
  const user = renderPrompt(STUDENT);

  await user.click(screen.getByRole("checkbox", { name: "Accountancy" }));
  await user.click(screen.getByRole("radio", { name: "Science" }));

  expect(names()).toEqual(["Physics", "Accountancy", "English Core"]);
  await user.click(screen.getByRole("checkbox", { name: "Accountancy" }));
  expect(names()).toEqual(["Physics", "English Core"]);
});

test("a failed save says so and can be tried again", async () => {
  saveProfile.mockRejectedValueOnce(new Error("offline"));
  const user = renderPrompt(STUDENT);
  await user.click(screen.getByRole("checkbox", { name: "Physics" }));

  await user.click(screen.getByRole("button", { name: "Save" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(
    /couldn't save that/,
  );
  expect(prompt()).toBeTruthy();
  expect(localStorage.getItem(SUBJECTS_ASKED_KEY)).toBeNull();
});

test.each([
  ["has already chosen", { profile: { subject_ids: ["physics"] } }],
  ["is a teacher", { profile: { account_type: "teacher" }, curriculum: null }],
  ["still owes a phone number", { profile: { phone_number: null } }],
  ["still owes consent", { profile: { consent_at: null } }],
] as const)("nobody is asked who %s", (_, change) => {
  renderPrompt({
    ...STUDENT,
    ...change,
    profile: { ...STUDENT.profile!, ...change.profile },
  } as Me);

  expect(prompt()).toBeNull();
});
