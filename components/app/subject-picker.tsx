"use client";

import { CheckIcon } from "lucide-react";
import { useId, useState } from "react";

import { cn } from "@/lib/utils";

type Subject = { id: string; name: string; streams: readonly string[] };

const STREAM_LABELS: Record<string, string> = {
  science: "Science",
  commerce: "Commerce",
  humanities: "Humanities",
};

/** The most the profile keeps; the backend refuses a longer list. */
const MAX_SUBJECTS = 12;

const FOCUS = "has-focus-visible:ring-3 has-focus-visible:ring-ring/50";
const PRESS =
  "transition-[border-color,background-color,color,transform] duration-150 ease-out active:scale-[0.98] motion-reduce:active:scale-100";

/**
 * Tick the subjects you study.
 *
 * Each subject is a tile with its own tick box, so it reads as "choose
 * several" and is easy to hit on a phone. In Classes 11 and 12 a stream
 * narrows the list to what that stream takes, so nobody reads thirty subjects
 * to find six; "All" is always there to undo it. A running count says how many
 * are ticked, including any the stream has scrolled out of mind.
 *
 * The list scrolls inside itself in a window or a settings row. `inline` lets
 * it run to its full height where the page itself scrolls.
 */
export function SubjectPicker({
  subjects,
  value,
  onChange,
  inline = false,
}: {
  subjects: readonly Subject[];
  value: readonly string[];
  onChange: (subjectIds: string[]) => void;
  inline?: boolean;
}) {
  const streamName = useId();
  const [picked, setStream] = useState<string | null>(null);
  const streams = Object.keys(STREAM_LABELS).filter((name) =>
    subjects.some((subject) => subject.streams.includes(name)),
  );
  // The class can change while this is open, to one without that stream.
  const stream = picked && streams.includes(picked) ? picked : null;
  const shown = subjects.filter(
    (subject) =>
      !stream || subject.streams.includes(stream) || value.includes(subject.id),
  );

  const toggle = (id: string) =>
    onChange(
      value.includes(id)
        ? value.filter((ticked) => ticked !== id)
        : // Kept in the catalog's order, whatever order they were ticked in.
          subjects
            .map((subject) => subject.id)
            .filter((known) => known === id || value.includes(known)),
    );

  // A saved subject the class no longer has is not on show, so not counted.
  const count = subjects.filter((subject) => value.includes(subject.id)).length;
  const full = count >= MAX_SUBJECTS;

  return (
    <div className="flex flex-col gap-4">
      {streams.length ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium" id={`${streamName}-label`}>
            Your stream
          </p>
          <div
            role="radiogroup"
            aria-labelledby={`${streamName}-label`}
            className="flex flex-wrap gap-2"
          >
            {[null, ...streams].map((name) => (
              <label
                key={name ?? "all"}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center rounded-full border border-border px-4 text-sm hover:border-foreground/40 has-checked:border-primary has-checked:bg-primary has-checked:font-semibold has-checked:text-primary-foreground",
                  FOCUS,
                  PRESS,
                )}
              >
                <input
                  type="radio"
                  name={streamName}
                  className="sr-only"
                  checked={stream === name}
                  onChange={() => setStream(name)}
                />
                {name ? STREAM_LABELS[name] : "All"}
              </label>
            ))}
          </div>
        </div>
      ) : null}

      <div className="flex flex-col gap-1">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <p role="status" className="text-sm text-muted-foreground">
            {full
              ? `${count} selected, the most you can choose`
              : count
                ? `${count} selected`
                : "None selected yet"}
          </p>
          {count ? (
            <button
              type="button"
              onClick={() => onChange([])}
              className="min-h-11 rounded-md px-2 text-sm font-medium underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              Clear
            </button>
          ) : null}
        </div>
        <fieldset
          className={cn(
            "grid grid-cols-1 gap-2 sm:grid-cols-2",
            // The padding keeps focus rings from being cut off by the scroll.
            inline ? null : "-m-1 max-h-[45dvh] overflow-y-auto p-1",
          )}
        >
          <legend className="sr-only">Subjects</legend>
          {shown.map((subject) => (
            <label
              key={subject.id}
              className={cn(
                "group flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-border px-3.5 py-2.5 leading-snug hover:border-foreground/40 has-checked:border-primary has-checked:bg-primary/6 has-checked:font-medium has-disabled:cursor-not-allowed has-disabled:opacity-50",
                FOCUS,
                PRESS,
              )}
            >
              <input
                type="checkbox"
                className="peer sr-only"
                checked={value.includes(subject.id)}
                disabled={full && !value.includes(subject.id)}
                onChange={() => toggle(subject.id)}
              />
              <span
                aria-hidden="true"
                className="flex size-5 shrink-0 items-center justify-center rounded-[6px] border border-muted-foreground text-primary-foreground transition-colors duration-150 ease-out peer-checked:border-primary peer-checked:bg-primary"
              >
                <CheckIcon
                  className="size-3.5 scale-75 opacity-0 transition-[opacity,transform] duration-150 ease-out group-has-checked:scale-100 group-has-checked:opacity-100 motion-reduce:transition-none"
                  strokeWidth={3}
                />
              </span>
              {subject.name}
            </label>
          ))}
        </fieldset>
      </div>
    </div>
  );
}
