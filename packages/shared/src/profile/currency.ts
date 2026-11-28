import { copy } from "../copy/index.js";
import { fail, ok, type ParseResult } from "../parse.js";

export const currencyCodes: readonly string[] = Intl.supportedValuesOf("currency");

const known = new Set(currencyCodes);

export function parseCurrency(input: unknown): ParseResult<string | null> {
  if (input === undefined || input === null || input === "") return ok(null);
  const code = typeof input === "string" ? input.trim().toUpperCase() : null;
  return code !== null && known.has(code) ? ok(code) : fail(copy.app.settings.profile.currencyError);
}
