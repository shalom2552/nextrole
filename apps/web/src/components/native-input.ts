import type { InputHTMLAttributes } from "react";

type NativeInputProps = Pick<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "inputMode" | "autoComplete" | "autoCapitalize" | "autoCorrect" | "spellCheck" | "enterKeyHint"
>;

const typed = { autoComplete: "off", enterKeyHint: "done" } as const;
const verbatim = { ...typed, autoCapitalize: "none", autoCorrect: "off", spellCheck: false } as const;

export const nativeInput = {
  text: { ...typed, autoCapitalize: "sentences" },
  longText: { autoComplete: "off", autoCapitalize: "sentences" },
  url: { ...verbatim, inputMode: "url" },
  email: { ...verbatim, inputMode: "email" },
  phone: { ...typed, inputMode: "tel" },
  number: { ...typed, type: "number", inputMode: "decimal" },
  wholeNumber: { ...typed, type: "number", inputMode: "numeric" },
  decimal: { ...typed, inputMode: "decimal" },
  integer: { ...typed, inputMode: "numeric" },
  search: { ...typed, enterKeyHint: "search" },
} satisfies Record<string, NativeInputProps>;

export const inputName = (scope: string, key: string) => `${scope}-${key}`;
