"use client";

import {
  getCountries,
  getCountryCallingCode,
  type CountryCode,
} from "libphonenumber-js/mobile";
import { ChevronDownIcon } from "lucide-react";
import { useId } from "react";

import { FieldError, FieldLabel } from "@/components/forms/fields";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_PHONE_COUNTRY,
  PHONE_MAX_LENGTH,
} from "@/lib/onboarding/profile-form";

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });

/** India first, then every other country by name. */
const COUNTRIES = [
  DEFAULT_PHONE_COUNTRY,
  ...getCountries()
    .filter((country) => country !== DEFAULT_PHONE_COUNTRY)
    .sort((a, b) =>
      (regionNames.of(a) ?? a).localeCompare(regionNames.of(b) ?? b),
    ),
].map((country) => ({
  country,
  code: `+${getCountryCallingCode(country)}`,
  name: regionNames.of(country) ?? country,
}));

/**
 * A phone number: the country code, India to begin with, then the number.
 * The code shows as +91; opening it lists every country by name (a native
 * list, which phones turn into their own picker).
 */
export function PhoneField({
  label = "WhatsApp / phone number",
  country,
  number,
  onChange,
  error,
}: {
  label?: string;
  country: CountryCode;
  number: string;
  onChange: (changes: {
    phoneCountry?: CountryCode;
    phoneNumber?: string;
  }) => void;
  error?: string;
}) {
  const id = useId();
  const code = `+${getCountryCallingCode(country)}`;

  return (
    <div className="flex flex-col gap-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <div className="flex gap-2">
        <div className="glass-well relative flex h-11 shrink-0 items-center gap-1 rounded-xl border border-input px-3 has-[select:focus-visible]:border-ring has-[select:focus-visible]:ring-3 has-[select:focus-visible]:ring-ring/50">
          <span className="tabular-nums" aria-hidden="true">
            {code}
          </span>
          <ChevronDownIcon
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
          <select
            aria-label="Country code"
            value={country}
            onChange={(event) =>
              onChange({ phoneCountry: event.target.value as CountryCode })
            }
            // The list opens in the browser's own colours: tell it which theme
            // is on, and paint the options like the app's other menus.
            className="absolute inset-0 cursor-pointer bg-popover text-popover-foreground opacity-0 [color-scheme:light] dark:[color-scheme:dark]"
          >
            {COUNTRIES.map((option) => (
              <option
                key={option.country}
                value={option.country}
                className="bg-popover text-popover-foreground"
              >
                {option.name} ({option.code})
              </option>
            ))}
          </select>
        </div>
        <Input
          id={id}
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          maxLength={PHONE_MAX_LENGTH}
          value={number}
          onChange={(event) => onChange({ phoneNumber: event.target.value })}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className="h-11 px-3.5 tabular-nums md:text-base"
        />
      </div>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}
