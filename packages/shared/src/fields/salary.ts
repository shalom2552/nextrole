import { copy, list } from "../copy/index.js";
import { type SalaryPeriod, salaryPeriods } from "../fixed-lists.js";
import { fail, isRecord, ok, type ParseResult } from "../parse.js";

export interface Salary {
  amount: number;
  period: SalaryPeriod;
}

const perYear: Record<SalaryPeriod, number> = { year: 1, month: 12, week: 52, hour: 2080 };

export const isSalaryPeriod = (value: unknown): value is SalaryPeriod => salaryPeriods.values.some((entry) => entry.value === value);

export const maxSalaryAmount = 10_000_000_000;

const periodWords = list(
  salaryPeriods.values.map((entry) => copy.optionLists.fixed.salaryPeriods.sentence[entry.value]),
  "or",
);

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

const salaryPeriodWords = (period: SalaryPeriod) => copy.optionLists.fixed.salaryPeriods.sentence[period];

export const salaryText = ({ amount, period }: Salary, locales?: string) => `${amount.toLocaleString(locales)} ${salaryPeriodWords(period)}`;

export function yearlySalary(value: unknown): number | null {
  const parsed = parseSalary("", value);
  return parsed.ok && parsed.value ? parsed.value.amount * perYear[parsed.value.period] : null;
}
