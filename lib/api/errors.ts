import { isAxiosError } from "axios";

/** The HTTP status behind a failed API call, if the server answered at all. */
export function httpStatus(error: unknown): number | undefined {
  if (isAxiosError(error)) return error.response?.status;
  if (typeof error === "object" && error !== null && "status" in error) {
    const status = (error as { status?: unknown }).status;
    return typeof status === "number" ? status : undefined;
  }
  return undefined;
}

/** True when retrying could plausibly help: no answer, or a server fault. */
export function isWorthRetrying(error: unknown): boolean {
  const status = httpStatus(error);
  return status === undefined || status >= 500;
}

/** True when the session is no longer accepted and the person must sign in. */
export function isSignedOutError(error: unknown): boolean {
  return httpStatus(error) === 401;
}

/** True when the account behind the session has been deleted, here or elsewhere. */
export function isAccountDeletedError(error: unknown): boolean {
  if (!isAxiosError(error) || error.response?.status !== 401) return false;
  const detail = (error.response.data as { detail?: unknown } | undefined)
    ?.detail;
  return (
    typeof detail === "object" &&
    detail !== null &&
    (detail as { code?: unknown }).code === "ACCOUNT_DELETED"
  );
}

/**
 * The server's own explanation when it refuses a change it understood, such
 * as subjects for a class the student has left. It says what to do next.
 */
export function refusalReason(error: unknown): string | undefined {
  if (httpStatus(error) !== 409) return undefined;
  const detail = (error as { response?: { data?: { detail?: unknown } } })
    .response?.data?.detail;
  return typeof detail === "string" ? detail : undefined;
}
