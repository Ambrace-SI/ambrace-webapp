// @vitest-environment jsdom
import { AxiosError, AxiosHeaders } from "axios";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { readSignInNotice } from "@/lib/auth/handoff";

/**
 * Deleting the account, between the button and the sign-in screen. The
 * server, the sign-in library and leaving the page are stand-ins; the note
 * for the sign-in screen is the real one, in sessionStorage.
 */
const deleteMe = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/me", () => ({ deleteMe: () => deleteMe() }));

const fetchAuthSession = vi.hoisted(() => vi.fn());
vi.mock("aws-amplify/auth", () => ({
  fetchAuthSession: (options: unknown) => fetchAuthSession(options),
}));
vi.mock("@/lib/auth/client", () => ({ configureAuth: vi.fn() }));

const leaveAmbrace = vi.hoisted(() => vi.fn());
vi.mock("@/lib/app/sign-out", () => ({ leaveAmbrace }));

/** A failed request; with no status, the server never answered. */
function failure(status?: number) {
  return new AxiosError(
    "failed",
    status ? undefined : "ECONNABORTED",
    undefined,
    undefined,
    status
      ? {
          status,
          statusText: "",
          data: {},
          headers: {},
          config: { headers: new AxiosHeaders() },
        }
      : undefined,
  );
}

const FRESH = { tokens: { accessToken: { toString: () => "fresh" } } };

async function load() {
  // A fresh module each time: the one-at-a-time promise lives in it.
  vi.resetModules();
  return import("@/lib/account/delete-account");
}

beforeEach(() => {
  window.sessionStorage.clear();
  deleteMe.mockReset();
  deleteMe.mockResolvedValue(undefined);
  fetchAuthSession.mockReset();
  fetchAuthSession.mockResolvedValue(FRESH);
  leaveAmbrace.mockReset();
  leaveAmbrace.mockResolvedValue(undefined);
});

describe("when the server deletes the account", () => {
  test("the device signs out, counts account_deleted, and sign-in is told why", async () => {
    const { deleteAccount } = await load();

    await expect(deleteAccount()).resolves.toBe("deleted");

    expect(deleteMe).toHaveBeenCalledTimes(1);
    expect(leaveAmbrace).toHaveBeenCalledWith({ event: "account_deleted" });
    expect(readSignInNotice()).toBe("account-deleted");
  });

  test("a later deletion, by the next account in the same page, is sent again", async () => {
    const { deleteAccount } = await load();

    await expect(deleteAccount()).resolves.toBe("deleted");
    await expect(deleteAccount()).resolves.toBe("deleted");

    expect(deleteMe).toHaveBeenCalledTimes(2);
  });

  test("finishing a deletion the server already marked is not counted again", async () => {
    const { deleteAccount } = await load();

    await expect(deleteAccount({ resuming: true })).resolves.toBe("deleted");

    expect(deleteMe).toHaveBeenCalledTimes(1);
    expect(leaveAmbrace).toHaveBeenCalledWith({ event: null });
    expect(readSignInNotice()).toBe("account-deleted");
  });

  test("finishing while the student's own deletion runs joins it instead of racing it", async () => {
    let answer: () => void = () => undefined;
    deleteMe.mockReturnValue(new Promise<void>((done) => (answer = done)));
    const { deleteAccount } = await load();

    const own = deleteAccount();
    const finishing = deleteAccount({ resuming: true });
    answer();

    expect(finishing).toBe(own);
    await own;
    expect(deleteMe).toHaveBeenCalledTimes(1);
    expect(leaveAmbrace).toHaveBeenCalledTimes(1);
    expect(leaveAmbrace).toHaveBeenCalledWith({ event: "account_deleted" });
  });

  test("the note is written before leaving, so it survives a Google sign-out trip", async () => {
    let noteWhenLeaving: string | null = null;
    leaveAmbrace.mockImplementation(async () => {
      noteWhenLeaving = window.sessionStorage.getItem("ambrace.auth.notice");
    });
    const { deleteAccount } = await load();

    await deleteAccount();

    expect(noteWhenLeaving).toBe("account-deleted");
  });

  test("pressing again while it runs sends nothing more", async () => {
    let finish: () => void = () => undefined;
    deleteMe.mockReturnValue(new Promise<void>((done) => (finish = done)));
    const { deleteAccount } = await load();

    const first = deleteAccount();
    const second = deleteAccount();
    finish();

    expect(second).toBe(first);
    await first;
    expect(deleteMe).toHaveBeenCalledTimes(1);
    expect(leaveAmbrace).toHaveBeenCalledTimes(1);
  });
});

describe("when it fails, nothing on the device changes", () => {
  test.each([
    ["offline or timed out", undefined, "offline"],
    ["the server is busy", 503, "server"],
    ["the server failed", 500, "server"],
    ["too many tries", 429, "too-many"],
  ] as const)("%s", async (_, status, problem) => {
    deleteMe.mockRejectedValue(failure(status));
    const { deleteAccount, AccountDeletionFailed } = await load();

    const error = await deleteAccount().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(AccountDeletionFailed);
    expect((error as InstanceType<typeof AccountDeletionFailed>).problem).toBe(
      problem,
    );
    expect(leaveAmbrace).not.toHaveBeenCalled();
    expect(readSignInNotice()).toBeNull();
  });

  test("a retry after a failure sends the request again", async () => {
    deleteMe.mockRejectedValueOnce(failure(503));
    const { deleteAccount } = await load();

    await deleteAccount().catch(() => undefined);
    await expect(deleteAccount()).resolves.toBe("deleted");

    expect(deleteMe).toHaveBeenCalledTimes(2);
  });
});

describe("when the session is refused", () => {
  test("it is renewed once and the request sent again", async () => {
    deleteMe.mockRejectedValueOnce(failure(401));
    const { deleteAccount } = await load();

    await expect(deleteAccount()).resolves.toBe("deleted");

    expect(fetchAuthSession).toHaveBeenCalledWith({ forceRefresh: true });
    expect(deleteMe).toHaveBeenCalledTimes(2);
  });

  test("if it cannot be renewed, the student signs in again, told why, and nothing is counted", async () => {
    deleteMe.mockRejectedValue(failure(401));
    fetchAuthSession.mockRejectedValue(new Error("refresh token revoked"));
    const { deleteAccount } = await load();

    await expect(deleteAccount()).resolves.toBe("session-ended");

    expect(deleteMe).toHaveBeenCalledTimes(1);
    expect(leaveAmbrace).toHaveBeenCalledWith({ event: null });
    expect(readSignInNotice()).toBe("session-ended");
  });

  test("a renewed session that is refused too is not tried a third time", async () => {
    deleteMe.mockRejectedValue(failure(401));
    const { deleteAccount } = await load();

    await expect(deleteAccount()).resolves.toBe("session-ended");

    expect(deleteMe).toHaveBeenCalledTimes(2);
  });

  test("a renewal that hands back no token counts as ended", async () => {
    deleteMe.mockRejectedValue(failure(401));
    fetchAuthSession.mockResolvedValue({ tokens: undefined });
    const { deleteAccount } = await load();

    await expect(deleteAccount()).resolves.toBe("session-ended");
    expect(deleteMe).toHaveBeenCalledTimes(1);
  });
});
