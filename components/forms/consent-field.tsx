import { CheckIcon } from "lucide-react";
import { useId } from "react";

import { FieldError } from "@/components/forms/fields";
import { isEducator, type AccountType } from "@/types/profile";

export const PRIVACY_POLICY_URL = "https://ambrace.in/privacy/";

export const CONSENT_MISSING = "Tick the box to continue.";

/**
 * The one box everybody ticks before Ambrace keeps their details. It always
 * starts empty: consent has to be given, not left in place. The words are
 * versioned (CONSENT_VERSION in types/profile.ts): a change people must agree
 * to again needs a new version there and in the backend.
 */
export function ConsentField({
  accountType,
  checked,
  onChange,
  error,
}: {
  accountType: AccountType;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}) {
  const id = useId();
  const educator = isEducator(accountType);
  return (
    <div className="flex flex-col gap-2">
      <div className="group flex items-start gap-3 text-sm leading-relaxed">
        <span className="relative mt-0.5 flex size-5 shrink-0">
          <input
            id={id}
            type="checkbox"
            // Larger than the box it draws, so a thumb can find it.
            className="peer absolute -inset-3 z-10 cursor-pointer opacity-0"
            checked={checked}
            onChange={(event) => onChange(event.target.checked)}
            aria-required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
          />
          <span
            aria-hidden="true"
            className="flex size-5 items-center justify-center rounded-[6px] border border-muted-foreground text-primary-foreground peer-checked:border-primary peer-checked:bg-primary peer-focus-visible:ring-3 peer-focus-visible:ring-ring/50 peer-aria-invalid:border-destructive"
          >
            <CheckIcon
              className="size-3.5 opacity-0 group-has-checked:opacity-100"
              strokeWidth={3}
            />
          </span>
        </span>
        <label htmlFor={id} className="cursor-pointer">
          {educator
            ? "I'm 18 or older, and I agree to the "
            : "I'm 18 or older, or my parent or guardian agrees to me using Ambrace. I agree to the "}
          <a
            href={PRIVACY_POLICY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-4"
          >
            Privacy policy
          </a>
          .
        </label>
      </div>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
