import { expect, test } from "vitest";
import { copy, list } from "../copy/index.js";
import { salaryPeriods } from "../fixed-lists.js";
import { isSalaryPeriod, maxSalaryAmount, parseSalary, salaryText, yearlySalary } from "./salary.js";

test("a salary is an amount and a period, or nothing", () => {
  expect(parseSalary("Salary", { amount: 90000, period: "year" })).toEqual({ ok: true, value: { amount: 90000, period: "year" } });
  expect(parseSalary("Salary", { amount: 7500.5, period: "month" })).toEqual({ ok: true, value: { amount: 7500.5, period: "month" } });
  expect(parseSalary("Salary", null)).toEqual({ ok: true, value: null });
  expect(parseSalary("Salary", undefined)).toEqual({ ok: true, value: null });
});

test.each([
  ["a number alone", 90000],
  ["an amount with no period", { amount: 90000 }],
  ["a period with no amount", { period: "year" }],
  ["a stray key", { amount: 1, period: "year", currency: "EUR" }],
  ["a list", [90000, "year"]],
])("a salary refuses %s", (_case, input) => {
  expect(parseSalary("Salary", input)).toMatchObject({ ok: false, message: copy.fields.salary.amountAndPeriod("Salary") });
});

test("the amount is a number of 0 or more", () => {
  for (const amount of ["90000", Number.NaN, Number.POSITIVE_INFINITY, null]) {
    expect(parseSalary("Salary", { amount, period: "year" })).toEqual({ ok: false, message: copy.fields.value.mustBeNumber("Salary") });
  }
  expect(parseSalary("Salary", { amount: -1, period: "year" })).toEqual({ ok: false, message: copy.fields.value.atLeast("Salary", 0) });
  expect(parseSalary("Salary", { amount: 0, period: "year" })).toMatchObject({ ok: true });
});

test("the amount has a sane top, so a slip of the keyboard is caught at the field", () => {
  expect(parseSalary("Salary", { amount: maxSalaryAmount, period: "month" })).toMatchObject({ ok: true });
  expect(parseSalary("Salary", { amount: maxSalaryAmount + 1, period: "year" })).toEqual({ ok: false, message: copy.fields.value.atMost("Salary", maxSalaryAmount.toLocaleString("en-US")) });
  expect(parseSalary("Salary", { amount: 12345678901234, period: "month" })).toMatchObject({ ok: false });
});

test("a period is told apart from anything else", () => {
  expect(isSalaryPeriod("month")).toBe(true);
  expect(isSalaryPeriod("day")).toBe(false);
  expect(isSalaryPeriod(undefined)).toBe(false);
});

test("the period is one of the fixed salary periods", () => {
  expect(parseSalary("Salary", { amount: 1, period: "day" })).toEqual({
    ok: false,
    message: copy.fields.salary.period(
      "Salary",
      list(
        salaryPeriods.values.map((entry) => copy.optionLists.fixed.salaryPeriods.sentence[entry.value]),
        "or",
      ),
    ),
  });
});

test("the yearly value counts a month 12 times, a week 52 and an hour 2,080", () => {
  expect(yearlySalary({ amount: 90000, period: "year" })).toBe(90000);
  expect(yearlySalary({ amount: 7500, period: "month" })).toBe(90000);
  expect(yearlySalary({ amount: 2000, period: "week" })).toBe(104000);
  expect(yearlySalary({ amount: 50, period: "hour" })).toBe(104000);
  expect(yearlySalary(null)).toBeNull();
  expect(yearlySalary({ amount: "1", period: "month" })).toBeNull();
  expect(yearlySalary({ amount: 1, period: "day" })).toBeNull();
});

test("a salary reads with its period in running text", () => {
  expect(salaryText({ amount: 90000, period: "year" }, "en-US")).toBe(`90,000 ${copy.optionLists.fixed.salaryPeriods.sentence.year}`);
  expect(salaryText({ amount: 7500, period: "month" }, "en-US")).toBe(`7,500 ${copy.optionLists.fixed.salaryPeriods.sentence.month}`);
});
