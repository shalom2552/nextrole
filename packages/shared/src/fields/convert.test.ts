import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { type ConvertContext, convertValue, isTimeZone, seedOptionNames, valueText } from "./convert.js";
import type { CustomFieldSettings } from "./custom-fields.js";

const text: CustomFieldSettings = { kind: "text" };
const longText: CustomFieldSettings = { kind: "longText" };
const url: CustomFieldSettings = { kind: "url" };
const email: CustomFieldSettings = { kind: "email" };
const phone: CustomFieldSettings = { kind: "phone" };
const checkbox: CustomFieldSettings = { kind: "checkbox" };
const number: CustomFieldSettings = { kind: "number", min: null, max: null };
const oneToFive: CustomFieldSettings = { kind: "number", min: 1, max: 5 };
const date: CustomFieldSettings = { kind: "date", time: false };
const dateTime: CustomFieldSettings = { kind: "date", time: true };
const single: CustomFieldSettings = { kind: "list", list: "locations", several: false };
const several: CustomFieldSettings = { kind: "list", list: "locations", several: true };
const otherSingle: CustomFieldSettings = { kind: "list", list: "organization-kinds", several: false };
const relation: CustomFieldSettings = { kind: "relation", target: "contacts", several: false };
const relations: CustomFieldSettings = { kind: "relation", target: "contacts", several: true };
const orgRelation: CustomFieldSettings = { kind: "relation", target: "organizations", several: false };
const salary: CustomFieldSettings = { kind: "salary" };

const ada = { id: "c-ada", name: "Ada" };
const grace = { id: "c-grace", name: "Grace" };
const people = [ada, grace];

const remote = { id: "o-remote", name: "Remote" };
const hybrid = { id: "o-hybrid", name: "Hybrid" };
const onSite = { id: "o-onsite", name: "On-site" };
const locations = [remote, hybrid, onSite];
const kinds = [{ id: "k-remote", name: "remote" }];

const context = (from: CustomFieldSettings, to: CustomFieldSettings): ConvertContext => ({
  from: from.kind === "relation" ? people : from.kind === "list" ? (from.list === "locations" ? locations : kinds) : [],
  to: to.kind === "list" ? (to.list === "locations" ? locations : kinds) : [],
  timeZone: "Asia/Jerusalem",
});

const yes = copy.fields.yes;
const { year, month } = copy.optionLists.fixed.salaryPeriods;
const perYear = year.toLowerCase();
const perMonth = month.toLowerCase();

const kept = (value: unknown) => ({ value, lost: null });
const lostAll = (shown: string) => ({ value: null, lost: shown });

test.each([
  ["text to long text", "Hello", text, longText, kept("Hello")],
  ["long text to text joins lines", "a\n  b", longText, text, kept("a b")],
  ["long text too long for text", "x".repeat(501), longText, text, lostAll("x".repeat(501))],
  ["text to URL adds https", "example.com", text, url, kept("https://example.com")],
  ["text to URL that is not one", "hello", text, url, lostAll("hello")],
  ["URL to text", "https://a.io", url, text, kept("https://a.io")],
  ["text to email", "a@b.io", text, email, kept("a@b.io")],
  ["text to email that is not one", "nope", text, email, lostAll("nope")],
  ["email to phone", "a@b.io", email, phone, lostAll("a@b.io")],
  ["text to phone", "+1 555 0100", text, phone, kept("+1 555 0100")],
  ["phone to text", "+1 555 0100", phone, longText, kept("+1 555 0100")],
  ["text to number", " 42.5 ", text, number, kept(42.5)],
  ["text to number that is not one", "about 40", text, number, lostAll("about 40")],
  ["text to number out of range", "7", text, oneToFive, lostAll("7")],
  ["number into a new range", 3, number, oneToFive, kept(3)],
  ["number out of a new range", 9, number, oneToFive, lostAll("9")],
  ["number to text", 3.5, number, text, kept("3.5")],
  ["number to date", 3, number, date, lostAll("3")],
  ["text to date", "2026-03-04", text, date, kept("2026-03-04")],
  ["text to date that is not one", "2026-02-30", text, date, lostAll("2026-02-30")],
  ["date to text", "2026-03-04", date, text, kept("2026-03-04")],
  ["date gains a time at local midnight", "2026-03-04", date, dateTime, kept("2026-03-03T22:00:00.000Z")],
  ["date and time keeps the local day and reports the time lost", "2026-03-04T23:30:00.000Z", dateTime, date, { value: "2026-03-05", lost: "01:30" }],
  ["date and time to text in local time", "2026-03-04T08:30:00.000Z", dateTime, text, kept("2026-03-04 10:30")],
  ["local text to date and time", "2026-03-04 10:30", text, dateTime, kept("2026-03-04T08:30:00.000Z")],
  ["date and time stays as is", "2026-03-04T08:30:15.000Z", dateTime, dateTime, kept("2026-03-04T08:30:15.000Z")],
  ["date to number", "2026-03-04", date, number, lostAll("2026-03-04")],
  ["checkbox to text", true, checkbox, text, kept(yes)],
  ["text yes to checkbox", "YES", text, checkbox, kept(true)],
  ["text no to checkbox is empty", "no", text, checkbox, kept(null)],
  ["text to checkbox otherwise", "maybe", text, checkbox, lostAll("maybe")],
  ["number 1 to checkbox", 1, number, checkbox, kept(true)],
  ["checkbox to number", true, checkbox, number, lostAll(yes)],
  ["text to single by name, any case", "remote", text, single, kept(remote.id)],
  ["text to single with no match", "Office", text, single, lostAll("Office")],
  ["text to several splits on commas", "hybrid, Remote, Mars", text, several, { value: [hybrid.id, remote.id], lost: "Mars" }],
  ["single to text", remote.id, single, text, kept("Remote")],
  ["several to text in list order", [onSite.id, remote.id], several, text, kept("Remote, On-site")],
  ["single to several", hybrid.id, single, several, kept([hybrid.id])],
  ["several to single keeps the first", [onSite.id, remote.id], several, single, { value: remote.id, lost: "On-site" }],
  ["single to another list by name", remote.id, single, otherSingle, kept("k-remote")],
  ["single to another list with no match", hybrid.id, single, otherSingle, lostAll("Hybrid")],
  ["single to number", remote.id, single, number, lostAll("Remote")],
  ["text to relation", "Ada", text, relation, lostAll("Ada")],
  ["relation to text reads the title", ada.id, relation, text, kept("Ada")],
  ["several relations to text, in the order held", [grace.id, ada.id], relations, text, kept("Grace, Ada")],
  ["relation to number", ada.id, relation, number, lostAll("Ada")],
  ["relation to a list by name", ada.id, relation, single, lostAll("Ada")],
  ["relation to several keeps the record", ada.id, relation, relations, kept([ada.id])],
  ["several relations to one keep the first", [grace.id, ada.id], relations, relation, { value: grace.id, lost: "Ada" }],
  ["relations to the same count stay", [ada.id], relations, relations, kept([ada.id])],
  ["relation to another record type clears", ada.id, relation, orgRelation, lostAll("Ada")],
  ["several relations to another record type clear", [ada.id, grace.id], relations, orgRelation, lostAll("Ada, Grace")],
  ["number to salary is per year", 165000, number, salary, kept({ amount: 165000, period: "year" })],
  ["negative number to salary", -5, number, salary, lostAll("-5")],
  ["yearly salary to number keeps the amount", { amount: 165000, period: "year" }, salary, number, kept(165000)],
  ["monthly salary to number keeps the amount and reports the period lost", { amount: 7000, period: "month" }, salary, number, { value: 7000, lost: perMonth }],
  ["salary to number out of range", { amount: 9, period: "year" }, salary, oneToFive, lostAll(`9 ${perYear}`)],
  ["salary to text reads as the cell does", { amount: 165000, period: "year" }, salary, text, kept(`${(165000).toLocaleString()} ${perYear}`)],
  ["salary to date", { amount: 1, period: "year" }, salary, date, lostAll(`1 ${perYear}`)],
  ["text to salary", "165000", text, salary, lostAll("165000")],
  ["salary stays as is", { amount: 7000, period: "month" }, salary, salary, kept({ amount: 7000, period: "month" })],
  ["an empty value stays empty", null, text, number, kept(null)],
] as const)("%s", (_name, value, from, to, expected) => {
  expect(convertValue(value, from, to, context(from, to))).toEqual(expected);
});

test("valueText reads options by name and a checked box as its yes word", () => {
  expect(valueText([hybrid.id, remote.id], several, locations, "UTC")).toBe("Remote, Hybrid");
  expect(valueText(true, checkbox, [], "UTC")).toBe(yes);
  expect(valueText("2026-03-04T08:30:00.000Z", dateTime, [], "UTC")).toBe("2026-03-04 08:30");
});

test("valueText shows a relation's titles and skips a record it does not know", () => {
  expect(valueText([grace.id, "gone", ada.id], relations, people, "UTC")).toBe("Grace, Ada");
});

test("isTimeZone accepts IANA names only", () => {
  expect(isTimeZone("Europe/Berlin")).toBe(true);
  expect(isTimeZone("Mars/Base")).toBe(false);
  expect(isTimeZone(3)).toBe(false);
});

test("a new list's options are the trimmed distinct names, first spelling kept, ignoring case", () => {
  const zone = { from: [], timeZone: "UTC" };
  expect(seedOptionNames([" Remote ", "remote", "", null, "Hybrid", "REMOTE"], text, false, zone)).toEqual(["Remote", "Hybrid"]);
  expect(seedOptionNames(["Remote, Hybrid", "hybrid,On-site"], text, true, zone)).toEqual(["Remote", "Hybrid", "On-site"]);
  expect(seedOptionNames(["Remote, Hybrid"], text, false, zone)).toEqual(["Remote, Hybrid"]);
  expect(seedOptionNames([3, 3.5], number, false, zone)).toEqual(["3", "3.5"]);
  expect(seedOptionNames(["x".repeat(81), "ok"], text, false, zone)).toEqual(["ok"]);
  expect(seedOptionNames([ada.id, [grace.id, ada.id]], relations, true, { from: people, timeZone: "UTC" })).toEqual(["Ada", "Grace"]);
  expect(seedOptionNames([["o-hybrid", "o-remote"]], several, true, { from: locations, timeZone: "UTC" })).toEqual(["Remote", "Hybrid"]);
});

test("each value converts to the options seeded from it, losing nothing", () => {
  const values = ["Remote, Hybrid", "remote"];
  const names = seedOptionNames(values, text, true, { from: [], timeZone: "UTC" });
  const to = names.map((name, index) => ({ id: `n${index}`, name }));
  const target: CustomFieldSettings = { kind: "list", list: "locations", several: true };
  expect(values.map((value) => convertValue(value, text, target, { from: [], to, timeZone: "UTC" }))).toEqual([
    { value: ["n0", "n1"], lost: null },
    { value: ["n0"], lost: null },
  ]);
});
