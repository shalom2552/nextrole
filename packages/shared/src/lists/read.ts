import { isEmptyValue } from "../fields/values.js";

export const isKey = (value: unknown): value is string => typeof value === "string" && value !== "";

export const isOneOf = <T extends string>(options: readonly T[], value: unknown): value is T => options.includes(value as T);

export const holdsOnly = (input: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(input).length === keys.length && keys.every((key) => Object.hasOwn(input, key));

export const idsOf = (value: unknown): string[] => (isEmptyValue(value) ? [] : Array.isArray(value) ? value : [value]).filter((id) => typeof id === "string");
