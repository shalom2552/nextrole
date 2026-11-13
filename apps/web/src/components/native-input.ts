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

// Android autofill services that Chrome hands fields to take autocomplete="off" as a hint and sort a field by its name
// and label; a field with neither gets guessed from its id or placeholder and offered the user's address or card.
// Scoping each name to what it describes (`organizations-website`) keeps it from reading as the user's own data.
export const inputName = (scope: string, key: string) => `${scope}-${key}`;
