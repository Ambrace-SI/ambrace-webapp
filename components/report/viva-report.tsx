"use client";

import { ArrowUpRightIcon, CheckIcon, Loader2Icon } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { BackLink } from "@/components/app/back-link";
import { VivaFeedbackPrompt } from "@/components/report/viva-feedback-prompt";
import { Button } from "@/components/ui/button";
import { track } from "@/lib/analytics/events";
import { PRIVATE_CLASS } from "@/lib/analytics/privacy";
import { cn } from "@/lib/utils";
import { httpStatus } from "@/lib/api/errors";
import { HOME_PATH, REPORT_ID_PARAM } from "@/lib/auth/routes";
import { useVivaFeedback } from "@/lib/hooks/use-viva-result";
import {
  STAGE_LABELS,
  STAGES,
  type ConceptFinding,
  type Stage,
  type VivaFeedback,
} from "@/types/viva";

const DATE = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

/**
 * The report: where a student reads how it went.
 *
 * It is Paper, the reading surface, and there is no score anywhere: research
 * on feedback is clear that a mark next to comments makes students read the
 * mark and skip the comments. The order answers what a student wants to know:
 * how did it go, what do I do next, what was good, what is not secure yet,
 * and how do I practise; then, as a recap, where each idea stands.
 */
export function VivaReport() {
  const id = useSearchParams().get(REPORT_ID_PARAM) ?? "";
  const {
    data: session,
    error,
    isPending,
    refetch,
    preparation,
    retry,
  } = useVivaFeedback(id, (attempts) =>
    track("feedback_failed", { viva_session_id: id, attempts }),
  );

  // Once per report opened, when there is something to count.
  const feedback = session?.feedback ?? null;
  useEffect(() => {
    if (!session) return;
    const viva_session_id = session.viva_session_id;
    if (session.status !== "completed")
      return track("report_empty", { viva_session_id });
    if (!feedback) return;
    track("report_viewed", {
      viva_session_id,
      class_level: session.class_level,
      evidence_status: feedback.evidence_status,
      ...feedback.progress,
      strengths: feedback.strengths.length,
      areas_to_work_on: feedback.areas_to_work_on.length,
    });
  }, [session, feedback]);

  if (isPending) return <ReportOutline />;

  if (error) {
    // 422 is an address that could never be a viva; retrying cannot help.
    const missing = [404, 403, 422].includes(httpStatus(error) ?? 0);
    return (
      <Notice
        title={
          missing ? "We can't find that report" : "We couldn't load this report"
        }
        body={
          missing
            ? "It may have been removed, or it belongs to a different account."
            : "Check your connection and try again."
        }
        action={
          missing ? null : (
            <Button size="touch" onClick={() => void refetch()}>
              Try again
            </Button>
          )
        }
      />
    );
  }

  if (preparation === "preparing") return <Preparing />;

  if (preparation === "failed") {
    return (
      <Notice
        title="We couldn't prepare your feedback yet"
        body="Your viva is saved, so nothing is lost. Try again in a moment."
        action={
          <Button size="touch" onClick={retry}>
            Try again
          </Button>
        }
      />
    );
  }

  if (!feedback) {
    return (
      <Notice
        title="There's no report for this viva"
        body="It ended before the conversation could be saved. Start another whenever you're ready."
        action={<StartAnother />}
      />
    );
  }

  return (
    <main className="animate-rise mx-auto flex w-full max-w-2xl flex-1 flex-col gap-10 px-6 py-10 sm:px-10 sm:py-14">
      <div className="flex flex-col gap-4">
        <HomeLink />
        <p className="label-mono text-muted-foreground">
          Class {session.class_level} ·{" "}
          {DATE.format(new Date(session.started_at))}
        </p>
        <h1 className="text-2xl tracking-tight sm:text-3xl">{session.topic}</h1>
      </div>

      <ReportBody feedback={feedback} />

      {/* After everything there is to read, and before the way on. */}
      <VivaFeedbackPrompt
        key={session.viva_session_id}
        vivaSessionId={session.viva_session_id}
        evidenceStatus={feedback.evidence_status}
      />

      <div className="flex flex-col gap-3 border-t border-border pt-8 sm:flex-row">
        <StartAnother />
      </div>
    </main>
  );
}

/**
 * What there is to read in a report. Shared by the student's own report and
 * the copy their teacher reads, so both always say the same thing.
 */
export function ReportBody({ feedback }: { feedback: VivaFeedback }) {
  const assessed = feedback.evidence_status === "assessed";
  return (
    <>
      <section aria-label="Overview" className="flex flex-col gap-6">
        <p className={cn("text-lg text-pretty", PRIVATE_CLASS)}>
          {feedback.overview}
        </p>
        <NextGoal goal={feedback.next_goal} />
      </section>

      {assessed ? (
        <>
          <Points
            title="What went well"
            points={feedback.strengths.map((s) => ({ text: s.point }))}
            empty="Nothing was singled out this time."
            marker={<CheckIcon className="text-success" aria-hidden="true" />}
          />
          <Points
            title="Not secure yet"
            points={feedback.areas_to_work_on.map((a) => ({
              text: a.point,
              detail: a.misconception
                ? `The idea to rethink: ${a.misconception}`
                : undefined,
            }))}
            empty="Nothing stood out as a gap this time."
            marker={
              <ArrowUpRightIcon
                className="text-ember-text"
                aria-hidden="true"
              />
            }
          />
        </>
      ) : null}

      {feedback.next_steps.length > 0 ? (
        <section className="flex flex-col gap-4">
          <h2 className="label-mono text-muted-foreground">Practise next</h2>
          <ol className={cn("flex flex-col gap-5", PRIVATE_CLASS)}>
            {feedback.next_steps.map((step, index) => (
              <li key={index} className="flex gap-3">
                <span
                  className="label-mono mt-0.5 w-5 shrink-0 text-muted-foreground"
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <div className="flex flex-col gap-1">
                  <p>{step.action}</p>
                  <p className="text-sm text-muted-foreground">
                    Check yourself: {step.how_to_check}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {/* A recap of the findings above, idea by idea: after the actions, so it
          never stands between the student and what to do next. */}
      {assessed && feedback.concepts.some((c) => c.stage !== null) ? (
        <ProgressMap concepts={feedback.concepts} />
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="label-mono text-muted-foreground">
          What this viva could not show
        </h2>
        <p className={cn("text-sm text-muted-foreground", PRIVATE_CLASS)}>
          {feedback.coverage_note}
        </p>
      </section>
    </>
  );
}

/**
 * The one thing to do next, set apart. It carries the report's only Ember:
 * Ember stands for the student, and this goal is theirs to take on.
 */
function NextGoal({ goal }: { goal: string }) {
  return (
    <div className="glass-card relative flex flex-col gap-2 rounded-2xl p-5 pl-6">
      {/* A drawn edge: the card's own border style would override a border colour. */}
      <span
        className="absolute inset-y-4 left-0 w-1 rounded-r-full bg-ember"
        aria-hidden="true"
      />
      <p className="label-mono text-muted-foreground">Your next goal</p>
      <p className={cn("text-lg font-medium text-pretty", PRIVATE_CLASS)}>
        {goal}
      </p>
    </div>
  );
}

/**
 * Where the student is on each idea: one row per idea, in the order the
 * conversation took, each placed on the same four-step path so the next step
 * is in view. The stage is said in words; the dots only echo it. Ideas not
 * really tested are named, not judged.
 */
function ProgressMap({ concepts }: { concepts: ConceptFinding[] }) {
  const untested = concepts.filter((c) => c.stage === null);
  const placed = concepts.filter(
    (c): c is ConceptFinding & { stage: Stage } => c.stage !== null,
  );
  return (
    <section className="flex flex-col gap-4" aria-labelledby="progress-map">
      <div className="flex flex-col gap-1">
        <h2 id="progress-map" className="label-mono text-muted-foreground">
          Where you are on each idea
        </h2>
        <p className="text-sm text-muted-foreground">
          From this one conversation:{" "}
          {STAGES.map((stage) => STAGE_LABELS[stage]).join(" → ")}. Every idea
          can move along.
        </p>
      </div>
      <ul className="glass-card flex flex-col divide-y divide-border rounded-2xl">
        {placed.map((idea) => (
          <li
            key={idea.concept}
            // Stacked on a phone so the idea gets the full width; side by
            // side once there is room.
            className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
          >
            <span className={cn("min-w-0", PRIVATE_CLASS)}>{idea.concept}</span>
            <span className="flex shrink-0 items-center gap-2.5">
              <StageDots step={STAGES.indexOf(idea.stage)} />
              <span className="text-sm text-muted-foreground sm:w-24 sm:text-right">
                {STAGE_LABELS[idea.stage]}
              </span>
            </span>
          </li>
        ))}
      </ul>
      {untested.length > 0 ? (
        <p className={cn("text-sm text-muted-foreground", PRIVATE_CLASS)}>
          Not really tested this time:{" "}
          {untested.map((c) => c.concept).join(", ")}
        </p>
      ) : null}
    </section>
  );
}

function StageDots({ step }: { step: number }) {
  return (
    <span className="flex gap-1" aria-hidden="true">
      {STAGES.map((stage, index) => (
        <span
          key={stage}
          className={cn(
            "size-1.5 rounded-full",
            index <= step ? "bg-foreground" : "bg-muted-foreground/30",
          )}
        />
      ))}
    </span>
  );
}

function Points({
  title,
  points,
  empty,
  marker,
}: {
  title: string;
  points: { text: string; detail?: string }[];
  empty: string;
  marker: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <h2 className="label-mono text-muted-foreground">{title}</h2>
      {points.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <ul className={cn("flex flex-col gap-3", PRIVATE_CLASS)}>
          {points.map((point, index) => (
            <li key={index} className="flex gap-3">
              <span className="flex h-[1.6em] w-5 shrink-0 items-start justify-center pt-1 [&_svg]:size-4">
                {marker}
              </span>
              <span className="flex flex-col gap-1">
                <span>{point.text}</span>
                {point.detail ? (
                  <span className="text-sm text-muted-foreground">
                    {point.detail}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * The feedback is being written from the conversation. Say what is happening
 * and roughly how long, so the wait reads as work, not as a stall.
 */
function Preparing() {
  return (
    <main
      className="animate-rise mx-auto flex w-full max-w-2xl flex-1 flex-col gap-10 px-6 py-10 sm:px-10 sm:py-14"
      aria-busy="true"
    >
      <HomeLink />
      <div className="flex flex-col gap-3" role="status" aria-live="polite">
        <p className="label-mono flex items-center gap-2 text-muted-foreground">
          <Loader2Icon className="size-3.5 animate-spin" aria-hidden="true" />
          Rewinding your viva
        </p>
        <h1 className="text-2xl tracking-tight sm:text-3xl">
          Finding what clicked and what&apos;s next
        </h1>
        <p className="text-muted-foreground">
          Your feedback is being written. It can take about a minute. Head out
          if you want, your report will be in Your vivas.
        </p>
      </div>
      <div className="glass-card h-24 animate-pulse rounded-2xl" />
      <div className="glass-card h-40 animate-pulse rounded-2xl" />
    </main>
  );
}

function StartAnother() {
  return (
    <Button asChild variant="ember" size="touch">
      <Link href={HOME_PATH}>Start another viva</Link>
    </Button>
  );
}

function HomeLink() {
  return <BackLink href={HOME_PATH}>Home</BackLink>;
}

function Notice({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action: ReactNode;
}) {
  return (
    <main className="animate-rise mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10 sm:px-10 sm:py-14">
      <HomeLink />
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl tracking-tight sm:text-3xl">{title}</h1>
        <p className="text-muted-foreground">{body}</p>
      </div>
      {action ? <div className="flex">{action}</div> : null}
    </main>
  );
}

/** The report's shape while it loads, so nothing jumps when it arrives. */
export function ReportOutline() {
  return (
    <main
      className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-10 px-6 py-10 sm:px-10 sm:py-14"
      aria-busy="true"
    >
      <p className="sr-only" role="status">
        Loading your report
      </p>
      <div className="flex flex-col gap-4">
        <div className="h-4 w-36 animate-pulse rounded bg-muted" />
        <div className="h-8 w-80 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="glass-card h-24 animate-pulse rounded-2xl" />
      <div className="glass-card h-40 animate-pulse rounded-2xl" />
    </main>
  );
}
