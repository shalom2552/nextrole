import { copy } from "../copy/index.js";
import { type SalaryPeriod, salaryPeriods } from "../fixed-lists.js";
import { fail, isRecord, ok, type ParseResult } from "../parse.js";

export interface Salary {
  amount: number;
  period: SalaryPeriod;
}

const perYear: Record<SalaryPeriod, number> = { year: 1, month: 12 };

export const isSalaryPeriod = (value: unknown): value is SalaryPeriod => salaryPeriods.values.some((entry) => entry.value === value);

// Room for a year's pay in a currency with small units (ten billion dong is a senior engineer's), but not for a key held down.
export const maxSalaryAmount = 10_000_000_000;

// Lowercased in code because the labels are a fixed list's, not terms.
const periodWords = salaryPeriods.values.map((entry) => entry.label.toLowerCase()).join(" or ");

// An amount and its period come together or not at all, so a value is never half a salary.
export function parseSalary(label: string, input: unknown): ParseResult<Salary | null> {
  if (input === undefined || input === null) return ok(null);
  const keys = isRecord(input) ? Object.keys(input) : [];
  if (!isRecord(input) || keys.length !== 2 || !Object.hasOwn(input, "amount") || !Object.hasOwn(input, "period")) {
    return fail(copy.fields.salary.amountAndPeriod(label));
  }
  const { amount, period } = input;
  if (typeof amount !== "number" || !Number.isFinite(amount)) return fail(copy.fields.value.mustBeNumber(label));
  if (amount < 0) return fail(copy.fields.value.atLeast(label, 0));
  if (amount > maxSalaryAmount) return fail(copy.fields.value.atMost(label, maxSalaryAmount.toLocaleString("en-US")));
  if (!isSalaryPeriod(period)) return fail(copy.fields.salary.period(label, periodWords));
  return ok({ amount, period });
}

const salaryPeriodWords = (period: SalaryPeriod) => salaryPeriods.values.find((entry) => entry.value === period)?.label.toLowerCase() ?? "";

// "165,000 per year"; `locales` left out reads in the runtime's own, which the api and web may not share.
export const salaryText = ({ amount, period }: Salary, locales?: string) => `${amount.toLocaleString(locales)} ${salaryPeriodWords(period)}`;

// What sorting and filtering compare: the amount over a year. Anything that is not a salary reads as empty.
export function yearlySalary(value: unknown): number | null {
  const parsed = parseSalary("", value);
  return parsed.ok && parsed.value ? parsed.value.amount * perYear[parsed.value.period] : null;
}
