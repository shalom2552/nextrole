import type { Forms } from "./terms.js";

const plurals = new Intl.PluralRules("en-US");

export const quote = (text: string) => `“${text}”`;

// The word alone, for a sentence that puts the number elsewhere or agrees a verb ("has", "have").
export const plural = (n: number, forms: Forms) => (plurals.select(n) === "one" ? forms.one : forms.many);

export const count = (n: number, forms: Forms) => `${n} ${plural(n, forms)}`;

// A name in its sentence form that starts a sentence: "Hiring role “Recruiter” deleted".
export const capitalized = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

const joiners = {
  and: new Intl.ListFormat("en-US", { type: "conjunction" }),
  or: new Intl.ListFormat("en-US", { type: "disjunction" }),
};

export const list = (items: readonly string[], joiner: "and" | "or") => joiners[joiner].format(items);

// By the first letter, which holds for every name the app has; "an hour" or "a user" would need a word list.
export const article = (word: string, { start = false } = {}) => {
  const an = /^[aeiou]/i.test(word);
  if (start) return an ? "An" : "A";
  return an ? "an" : "a";
};
