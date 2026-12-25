// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { ConsentPrompt } from "@/components/app/consent-prompt";
import type { Me, Profile, ProfileUpdate } from "@/types/profile";

const saveProfile = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/me", () => ({
  getMe: () => new Promise(() => undefined),
  saveProfile,
}));
const leaveAmbrace = vi.hoisted(() => vi.fn());
vi.mock("@/lib/app/sign-out", () => ({ leaveAmbrace }));

/** An account created before the consent box existed. */
const OLD_PROFILE: Profile = {
  name: "Asha Rao",
  phone_number: "+919876543210",
  account_type: "student",
  class_level: 9,
  board: "CBSE",
  school_name: null,
  school_address: null,
  preferred_language: "hi",
  consent_at: null,
  created_at: "2026-11-01T10:00:00Z",
  updated_at: "2026-11-01T10:00:00Z",
};

function renderPrompt(changes: Partial<Profile> = {}) {
  const me: Me = {
    user_id: "user-1",
    onboarding_complete: true,
    profile: { ...OLD_PROFILE, ...changes },
  };
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  client.setQueryData(["me"], me);
  render(
    <QueryClientProvider client={client}>
      <ConsentPrompt />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const prompt = () =>
  screen.queryByRole("dialog", { name: "Before you carry on" });

beforeEach(() => {
  saveProfile.mockReset();
  saveProfile.mockImplementation(async (request: ProfileUpdate) => ({
    user_id: "user-1",
    onboarding_complete: true,
    profile: {
      ...OLD_PROFILE,
      ...request,
      consent_at: "2026-12-25T10:00:00Z",
    },
  }));
});
afterEach(cleanup);

test("an account without consent is asked, and cannot close the window", async () => {
  const user = renderPrompt();

  await user.keyboard("{Escape}");

  expect(prompt()).toBeTruthy();
});

test.each([
  ["has consented", { consent_at: "2026-12-25T10:00:00Z" }],
  ["is on a backend that does not ask yet", { consent_at: undefined }],
  ["is asked for a phone number first", { phone_number: null }],
  // Stored before teachers were split out; the backend refuses to save it.
  [
    "is a stored parent",
    { account_type: "parent" as unknown as Profile["account_type"] },
  ],
])("nobody is asked who %s", (_, changes) => {
  renderPrompt(changes);

  expect(prompt()).toBeNull();
});

test("ticking and continuing sends the profile as it was, and closes", async () => {
  const user = renderPrompt();

  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByText("Tick the box to continue.")).toBeTruthy();
  expect(saveProfile).not.toHaveBeenCalled();

  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Continue" }));

  await waitFor(() => expect(prompt()).toBeNull());
  expect(saveProfile.mock.calls[0][0]).toEqual({
    name: "Asha Rao",
    phone_number: "+919876543210",
    account_type: "student",
    class_level: 9,
    board: "CBSE",
    school_name: null,
    school_address: null,
    consent_version: "2026-12",
  });
});

test("a failed save says so and keeps the window open", async () => {
  saveProfile.mockRejectedValue(new Error("offline"));
  const user = renderPrompt();

  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Continue" }));

  expect(await screen.findByText(/couldn't save that/)).toBeTruthy();
  expect(prompt()).toBeTruthy();
});

test("signing out is the way to leave without agreeing", async () => {
  const user = renderPrompt();

  await user.click(screen.getByRole("button", { name: "Sign out" }));

  expect(leaveAmbrace).toHaveBeenCalled();
});
