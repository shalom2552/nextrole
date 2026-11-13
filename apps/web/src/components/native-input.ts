import type { InputHTMLAttributes } from "react";

type NativeInputProps = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "inputMode" | "autoComplete" | "autoCapitalize" | "autoCorrect" | "spellCheck" | "enterKeyHint"
>;

// Every value typed here is about other people and organizations, never the user's own details, so autofill stays
// off: an autofill token would make the browser and keyboard offer the user's own address, card or email.
const typed = { autoComplete: "off", enterKeyHint: "done" } as const;
const verbatim = { ...typed, autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

export const nativeInput = {
  text: { ...typed, type: "text", autoCapitalize: "sentences" },
  longText: { autoComplete: "off", autoCapitalize: "sentences" },
  url: { ...verbatim, type: "url", inputMode: "url" },
  email: { ...verbatim, type: "email", inputMode: "email" },
  phone: { ...typed, type: "tel", inputMode: "tel" },
  number: { ...typed, type: "number", inputMode: "decimal" },
  integer: { ...typed, type: "number", inputMode: "numeric" },
  search: { ...typed, enterKeyHint: "search" },
} satisfies Record<string, NativeInputProps>;

// Chrome Autofill ignores autocomplete="off" as a type hint and guesses from the field's name, id, label and placeholder,
// so a name scoped to what it describes (`organizations-website`) keeps the guess off the user's own address or card.
// "off" itself still stops remembered-value history.
export const inputName = (scope: string, key: string) => `${scope}-${key}`;
