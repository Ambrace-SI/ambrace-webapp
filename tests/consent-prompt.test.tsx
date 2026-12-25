// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { ConsentPrompt } from "@/components/app/consent-prompt";
import type { Me, Profile } from "@/types/profile";

const { getMe, saveConsent } = vi.hoisted(() => ({
  getMe: vi.fn(),
  saveConsent: vi.fn(),
}));
vi.mock("@/lib/api/me", () => ({ getMe, saveConsent }));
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

const meWith = (changes: Partial<Profile>): Me => ({
  user_id: "user-1",
  onboarding_complete: true,
  profile: { ...OLD_PROFILE, ...changes },
});

function renderPrompt(changes: Partial<Profile> = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  client.setQueryData(["me"], meWith(changes));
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
  getMe.mockReset();
  getMe.mockReturnValue(new Promise(() => undefined));
  saveConsent.mockReset();
  saveConsent.mockResolvedValue(meWith({ consent_at: "2026-12-25T10:00:00Z" }));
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

test("ticking and continuing sends the consent alone, and closes", async () => {
  const user = renderPrompt();

  await user.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByText("Tick the box to continue.")).toBeTruthy();
  expect(saveConsent).not.toHaveBeenCalled();

  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Continue" }));

  await waitFor(() => expect(prompt()).toBeNull());
  // Never the profile: this copy may be older than one saved on a phone.
  expect(saveConsent).toHaveBeenCalledExactlyOnceWith({
    account_type: "student",
    consent_version: "2026-12",
  });
});

test("if the account became a teacher's elsewhere, that sentence is asked, unticked", async () => {
  saveConsent.mockRejectedValue(new Error("409"));
  getMe.mockResolvedValue(
    meWith({ account_type: "teacher", class_level: null }),
  );
  const user = renderPrompt();

  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Continue" }));

  const box = await screen.findByRole<HTMLInputElement>("checkbox", {
    name: "I'm 18 or older, and I agree to the Privacy policy.",
  });
  expect(box.checked).toBe(false);
});

test("a failed save says so, keeps the window open, and can be tried again", async () => {
  saveConsent.mockRejectedValue(new Error("offline"));
  const user = renderPrompt();

  await user.click(screen.getByRole("checkbox"));
  await user.click(screen.getByRole("button", { name: "Continue" }));

  expect(await screen.findByText(/couldn't save that/)).toBeTruthy();
  expect(prompt()).toBeTruthy();

  saveConsent.mockResolvedValue(meWith({ consent_at: "2026-12-25T10:00:00Z" }));
  await user.click(screen.getByRole("button", { name: "Continue" }));
  await waitFor(() => expect(prompt()).toBeNull());
});

test("signing out is the way to leave without agreeing", async () => {
  const user = renderPrompt();

  await user.click(screen.getByRole("button", { name: "Sign out" }));

  expect(leaveAmbrace).toHaveBeenCalled();
});
