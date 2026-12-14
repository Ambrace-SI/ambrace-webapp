// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { PhoneNumberPrompt } from "@/components/app/phone-number-prompt";
import type { Me, ProfileUpdate } from "@/types/profile";

const saveProfile = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/me", () => ({
  getMe: () => new Promise(() => undefined),
  saveProfile,
}));
const leaveAmbrace = vi.hoisted(() => vi.fn());
vi.mock("@/lib/app/sign-out", () => ({ leaveAmbrace }));

/** An account created before phone numbers were required. */
const OLD_ACCOUNT: Me = {
  user_id: "user-1",
  onboarding_complete: true,
  profile: {
    name: "Asha Rao",
    phone_number: null,
    account_type: "student",
    class_level: 9,
    board: "CBSE",
    school_name: null,
    school_address: null,
    preferred_language: "en",
    created_at: "2026-11-01T10:00:00Z",
    updated_at: "2026-11-01T10:00:00Z",
  },
};

function renderPrompt(me: Me) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity } },
  });
  client.setQueryData(["me"], me);
  render(
    <QueryClientProvider client={client}>
      <PhoneNumberPrompt />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

const prompt = () =>
  screen.queryByRole("dialog", {
    name: "Enter your WhatsApp / phone number",
  });

beforeEach(() => {
  saveProfile.mockReset();
  saveProfile.mockImplementation(async (request: ProfileUpdate) => ({
    ...OLD_ACCOUNT,
    profile: { ...OLD_ACCOUNT.profile!, ...request },
  }));
});
afterEach(cleanup);

test("an account without a number is asked for one, and cannot close the window", async () => {
  const user = renderPrompt(OLD_ACCOUNT);

  await user.keyboard("{Escape}");

  expect(prompt()).toBeTruthy();
  // Just the question and the field, India's code to begin with.
  expect(prompt()!.querySelector("p")).toBeNull();
  expect(
    (screen.getByLabelText("Country code") as HTMLSelectElement).value,
  ).toBe("IN");
  expect(document.activeElement).toBe(
    screen.getByLabelText("WhatsApp / phone number"),
  );
});

test("an account with a number, or still onboarding, is not asked", () => {
  renderPrompt({
    ...OLD_ACCOUNT,
    profile: { ...OLD_ACCOUNT.profile!, phone_number: "+919876543210" },
  });
  renderPrompt({ ...OLD_ACCOUNT, onboarding_complete: false, profile: null });

  expect(prompt()).toBeNull();
});

test("saving sends the profile as it was with the number added, and closes", async () => {
  const user = renderPrompt(OLD_ACCOUNT);

  await user.type(
    screen.getByLabelText("WhatsApp / phone number"),
    "98765 43210",
  );
  await user.click(screen.getByRole("button", { name: "Save" }));

  await waitFor(() => expect(prompt()).toBeNull());
  expect(saveProfile.mock.calls[0][0]).toEqual({
    name: "Asha Rao",
    phone_number: "+919876543210",
    account_type: "student",
    class_level: 9,
    preferred_language: "en",
    board: "CBSE",
    school_name: null,
    school_address: null,
  });
});

test("a malformed number is refused and nothing is sent", async () => {
  const user = renderPrompt(OLD_ACCOUNT);

  await user.type(screen.getByLabelText("WhatsApp / phone number"), "12345");
  await user.click(screen.getByRole("button", { name: "Save" }));

  expect(screen.getByText("Enter a valid mobile number.")).toBeTruthy();
  expect(saveProfile).not.toHaveBeenCalled();
});

test("signing out is the way to leave without answering", async () => {
  const user = renderPrompt(OLD_ACCOUNT);

  await user.click(screen.getByRole("button", { name: "Sign out" }));

  expect(leaveAmbrace).toHaveBeenCalled();
});
