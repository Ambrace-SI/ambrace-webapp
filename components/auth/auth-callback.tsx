"use client";

// Finishes a Google sign-in: this import makes the library read the one-time
// code in the address bar and exchange it for a session.
import "aws-amplify/auth/enable-oauth-listener";

import { getCurrentUser, signInWithRedirect } from "aws-amplify/auth";
import { Hub } from "aws-amplify/utils";
import Link from "next/link";
import { useEffect, useState } from "react";

import { AuthHeading } from "@/components/auth/auth-shell";
import { FormMessage } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics/events";
import { configureAuth } from "@/lib/auth/client";
import { takeReturnPath } from "@/lib/auth/handoff";
import { SIGN_IN_PATH } from "@/lib/auth/routes";

/** Long enough for a slow connection, short enough not to feel stuck. */
const GIVE_UP_AFTER_MS = 20_000;

/**
 * Cognito's answer to the one sign-in that linked Google to the student's
 * existing email and password account (AMBRACE-118): the link is made, but
 * that attempt ends in this error and the next one signs in. So we start the
 * next one for them, once.
 */
const LINKED_JUST_NOW = "Already found an entry for username";
const RETRIED_KEY = "ambrace.auth.google-retried";

function alreadyRetried(): boolean {
  try {
    return window.sessionStorage.getItem(RETRIED_KEY) !== null;
  } catch {
    // Without storage we could not tell a second retry from the first.
    return true;
  }
}

/** True the first time only, so a retry can never loop. */
function mayRetryOnce(): boolean {
  if (alreadyRetried()) return false;
  try {
    window.sessionStorage.setItem(RETRIED_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

function forgetRetry() {
  try {
    window.sessionStorage.removeItem(RETRIED_KEY);
  } catch {
    // Nothing was remembered.
  }
}

export function AuthCallback() {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    configureAuth();
    let finished = false;

    const enterApp = () => {
      if (finished) return;
      finished = true;
      forgetRetry();
      track("signed_in", { method: "google" });
      window.location.replace(takeReturnPath());
    };
    const fail = () => {
      if (finished) return;
      finished = true;
      forgetRetry();
      track("sign_in_failed", { method: "google", reason: "RedirectFailed" });
      setFailed(true);
    };
    const signInAgain = () => {
      if (finished) return;
      // Remembered only now, when the retry really starts: this effect can be
      // set up, torn down and set up again before that.
      if (!mayRetryOnce()) return fail();
      finished = true;
      signInWithRedirect({ provider: "Google" }).catch(() => {
        finished = false;
        fail();
      });
    };

    const answer = new URLSearchParams(window.location.search);
    const linkedJustNow =
      (answer.get("error_description") ?? "").includes(LINKED_JUST_NOW) &&
      !alreadyRetried();
    // Google or Cognito refused, or the student pressed "Cancel".
    if (answer.has("error") && !linkedJustNow) fail();

    const stopListening = Hub.listen("auth", ({ payload }) => {
      if (payload.event === "signInWithRedirect") enterApp();
      // The library has now cleared what it kept for the failed attempt, so a
      // new one can start without the two getting mixed up.
      if (payload.event === "signInWithRedirect_failure")
        (linkedJustNow ? signInAgain : fail)();
    });

    // The library may already have finished before we started listening. It
    // holds this call back until it has dealt with Google's answer and cleared
    // what it kept, so an answer here means the same as the events above.
    getCurrentUser().then(enterApp, () => {
      if (linkedJustNow) signInAgain();
    });

    const timer = window.setTimeout(fail, GIVE_UP_AFTER_MS);
    return () => {
      // Answers still on their way belong to a screen that is gone.
      finished = true;
      stopListening();
      window.clearTimeout(timer);
    };
  }, []);

  if (failed) {
    return (
      <>
        <AuthHeading title="That didn't work" />
        <div className="flex flex-col gap-5">
          <FormMessage tone="error">
            We couldn&apos;t finish signing you in with Google. Nothing was
            saved, so it&apos;s safe to try again.
          </FormMessage>
          <Button asChild size="touch" className="w-full">
            <Link href={SIGN_IN_PATH}>Back to sign in</Link>
          </Button>
        </div>
      </>
    );
  }

  return (
    <div
      className="flex flex-col items-center gap-6 py-16 text-center"
      role="status"
    >
      {/* No mark of its own: the signed-out frame already greets with one,
          right above this card. */}
      <p className="label-mono text-muted-foreground">Signing you in</p>
    </div>
  );
}
