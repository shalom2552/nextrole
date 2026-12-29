import { expect, test } from "vitest";
import { defineEntityType, isRequiredField } from "../entity-types.js";
import { copy } from "../copy/index.js";
import { tooLong } from "../parse.js";
import { duplicateValues, entityTitle, parseEntityValues, recordIdentity } from "./entity-values.js";
import { fieldTextLimits } from "./values.js";

const people = defineEntityType({
  slug: "people",
  labels: { title: { one: "Person", many: "People" }, sentence: { one: "person", many: "people" } },
  titleField: "name",
  fields: [
    { key: "name", label: "Name", kind: "text" },
    { key: "bio", label: "Bio", kind: "longText" },
    { key: "notes", label: "Notes", kind: "richText" },
    { key: "age", label: "Age", kind: "number" },
    { key: "born", label: "Born", kind: "date" },
    { key: "metAt", label: "Met at", kind: "date", time: true },
    { key: "active", label: "Active", kind: "checkbox" },
    { key: "website", label: "Website", kind: "url" },
    { key: "email", label: "Email", kind: "email" },
    { key: "phone", label: "Phone", kind: "phone" },
    { key: "color", label: "Color", kind: "singleOption", list: "palette" },
    { key: "colors", label: "Colors", kind: "multiOption", list: "palette" },
  ],
  searchable: ["name"],
  recordPage: { facts: [] },
  capabilities: { taggable: true, linkable: true, inNav: true, savedViews: true },
});

const red = "0190a1b2-0000-7000-8000-000000000001";
const blue = "0190a1b2-0000-7000-8000-000000000002";
const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

test("a new record with only its title gets every other field empty", () => {
  expect(parseEntityValues(people, { name: " Noa " }, "create")).toEqual({
    ok: true,
    value: {
      name: "Noa",
      bio: null,
      notes: null,
      age: null,
      born: null,
      metAt: null,
      active: false,
      website: null,
      email: null,
      phone: null,
      color: null,
      colors: [],
    },
  });
});

test("every kind keeps a valid value, normalized", () => {
  const result = parseEntityValues(
    people,
    {
      name: "Noa",
      bio: "Line one\nLine two",
      notes: paragraph("Met at a meetup"),
      age: 31.5,
      born: "1995-02-28",
      metAt: "2026-11-11T09:30:00+02:00",
      active: true,
      website: " noa.dev ",
      email: " noa@example.com ",
      phone: "+972 (50) 123-4567",
      color: red,
      colors: [blue, red],
    },
    "create",
  );

  expect(result).toEqual({
    ok: true,
    value: {
      name: "Noa",
      bio: "Line one\nLine two",
      notes: { doc: paragraph("Met at a meetup"), text: "Met at a meetup" },
      age: 31.5,
      born: "1995-02-28",
      metAt: "2026-11-11T07:30:00.000Z",
      active: true,
      website: "https://noa.dev",
      email: "noa@example.com",
      phone: "+972 (50) 123-4567",
      color: red,
      colors: [blue, red],
    },
  });
});

test("blank text and empty choices read as empty", () => {
  const result = parseEntityValues(people, { name: "Noa", bio: "  ", website: "", color: null, colors: [] }, "create");

  expect(result).toMatchObject({ ok: true, value: { bio: null, website: null, color: null, colors: [] } });
});

test("the title is required on create and cannot be cleared on update", () => {
  expect(parseEntityValues(people, {}, "create")).toEqual({
    ok: false,
    message: copy.fields.value.required("Name"),
    errors: { name: copy.fields.value.required("Name") },
  });
  expect(parseEntityValues(people, { name: "  " }, "update")).toMatchObject({ ok: false, errors: { name: copy.fields.value.required("Name") } });
});

test("an update holds only the fields it names", () => {
  expect(parseEntityValues(people, { phone: "050-1234567" }, "update")).toEqual({ ok: true, value: { phone: "050-1234567" } });
});

test("notes as long as the cap allows save", () => {
  expect(parseEntityValues(people, { name: "Noa", notes: paragraph("x".repeat(fieldTextLimits.richText)) }, "create").ok).toBe(true);
});

test.each([
  ["age", "31", copy.fields.value.mustBeNumber("Age")],
  ["age", Number.POSITIVE_INFINITY, copy.fields.value.mustBeNumber("Age")],
  ["born", "1995-02-30", copy.fields.value.date("Born")],
  ["metAt", "yesterday", copy.fields.value.dateTime("Met at")],
  ["active", "yes", copy.fields.value.checked("Active")],
  ["website", "javascript:alert(1)", copy.fields.value.url("Website")],
  ["website", "not a site", copy.fields.value.url("Website")],
  ["email", "noa@", copy.fields.value.email("Email")],
  ["phone", "call me", copy.fields.value.phone("Phone")],
  ["color", "red", copy.fields.value.oneOption("Color")],
  ["colors", [red, red], copy.fields.value.optionTwice("Colors")],
  ["colors", red, copy.fields.value.optionList("Colors")],
  ["notes", { type: "nope" }, copy.server.richTextError("Notes")],
  ["name", "x".repeat(501), tooLong("Name", 500)],
  ["notes", paragraph("x".repeat(fieldTextLimits.richText + 1)), tooLong("Notes", fieldTextLimits.richText)],
  ["name", 5, copy.fields.value.mustBeText("Name")],
])("%s rejects %j", (key, value, message) => {
  expect(parseEntityValues(people, { name: "Noa", [key]: value }, "create")).toMatchObject({
    ok: false,
    errors: { [key]: message },
  });
});

test("every error is reported, and unknown fields are refused", () => {
  expect(parseEntityValues(people, { name: "Noa", age: "x", shoeSize: 42 }, "update")).toEqual({
    ok: false,
    message: `${copy.fields.value.mustBeNumber("Age")} ${copy.fields.errors.unknownField("shoeSize")}`,
    errors: { age: copy.fields.value.mustBeNumber("Age"), shoeSize: copy.fields.errors.unknownField("shoeSize") },
  });
});

test("input that is not an object is refused", () => {
  expect(parseEntityValues(people, [], "create")).toEqual({ ok: false, message: copy.fields.errors.recordMustBeObject, errors: {} });
});

test("a record's second line is its first record-page fact, or none when that is empty", () => {
  const withFacts = { ...people, recordPage: { facts: ["colors", "bio"] } };
  const colors = people.fields.find((field) => field.key === "colors");
  expect(recordIdentity(withFacts, { values: { colors: [red] } }).subtitle).toEqual({ field: colors, value: [red] });
  expect(recordIdentity(withFacts, { values: { colors: [], bio: "Hi" } }).subtitle).toBeNull();
  expect(recordIdentity(people, { values: { colors: [red] } }).subtitle).toBeNull();
});

test("a type with a name's second part takes it as the second line, whatever its facts", () => {
  const seconded = { ...people, subtitleField: "bio" as const, recordPage: { facts: ["colors"] } };
  const bio = people.fields.find((field) => field.key === "bio");
  expect(recordIdentity(seconded, { values: { name: "Noa", colors: [red], bio: "Hi" } })).toEqual({ title: "Noa", subtitle: { field: bio, value: "Hi" }, oneLine: "Noa · Hi" });
});

test("an option as the name's second part ends the one-line name with the name the caller gives, and never with its id", () => {
  const seconded = { ...people, subtitleField: "color" as const };
  const color = people.fields.find((field) => field.key === "color");
  expect(recordIdentity(seconded, { values: { name: "Noa", color: red } })).toEqual({ title: "Noa", subtitle: { field: color, value: red }, oneLine: "Noa" });
  expect(recordIdentity(seconded, { values: { name: "Noa", color: red }, subtitleText: "Red" }).oneLine).toBe("Noa · Red");
  expect(recordIdentity(seconded, { values: { name: "Noa", color: null }, subtitleText: null }).oneLine).toBe("Noa");
});

test("a date as the name's second part stays off the one-line name, since only the reader can word it against their today", () => {
  const seconded = { ...people, subtitleField: "metAt" as const };
  expect(recordIdentity(seconded, { values: { name: "Noa", metAt: "2026-12-01T09:00:00.000Z" } }).oneLine).toBe("Noa");
  expect(recordIdentity(seconded, { values: { name: "Noa", metAt: "2026-12-01T09:00:00.000Z" }, subtitleText: "2026-12-01T09:00:00.000Z" }).oneLine).toBe("Noa");
});

test("a title the caller already read names the record", () => {
  expect(recordIdentity(people, { values: {}, title: "Noa" }).title).toBe("Noa");
});

const org = "0190a1b2-0000-7000-8000-0000000000f1";
const stage = "0190a1b2-0000-7000-8000-0000000000f2";
const city = "0190a1b2-0000-7000-8000-0000000000f3";

const jobs = defineEntityType({
  slug: "jobs",
  labels: { title: { one: "Job", many: "Jobs" }, sentence: { one: "job", many: "jobs" } },
  titleField: "employer",
  fields: [
    { key: "employer", label: "Employer", kind: "relation", target: "organizations", several: false },
    { key: "role", label: "Role", kind: "text" },
    { key: "stage", label: "Stage", kind: "singleOption", list: "stages", required: true },
    { key: "city", label: "City", kind: "singleOption", list: "locations", required: true },
  ],
  searchable: ["employer", "role"],
  recordPage: { facts: ["role"] },
  capabilities: { taggable: true, linkable: true, inNav: true, savedViews: true },
  duplicate: { reset: ["stage"] },
});

test("a required field is refused empty on create, unless its list starts it on an option", () => {
  expect(parseEntityValues(jobs, { employer: org, city }, "create")).toEqual({
    ok: true,
    value: { employer: org, role: null, stage: null, city },
  });
  expect(parseEntityValues(jobs, { employer: org }, "create")).toMatchObject({ ok: false, errors: { city: copy.fields.value.required("City") } });
  expect(parseEntityValues(jobs, { city }, "create")).toMatchObject({ ok: false, errors: { employer: copy.fields.value.required("Employer") } });
});

test("a required field cannot be cleared on update, even when its list starts it on an option", () => {
  expect(parseEntityValues(jobs, { stage: null }, "update")).toMatchObject({ ok: false, errors: { stage: copy.fields.value.required("Stage") } });
  expect(parseEntityValues(jobs, { city: "" }, "update")).toMatchObject({ ok: false, errors: { city: copy.fields.value.required("City") } });
  expect(parseEntityValues(jobs, { employer: null }, "update")).toMatchObject({ ok: false, errors: { employer: copy.fields.value.required("Employer") } });
  expect(parseEntityValues(jobs, { stage }, "update")).toEqual({ ok: true, value: { stage } });
});

test("the title, and only a field marked required, is required", () => {
  const [employer, role, stageField] = jobs.fields;
  expect([employer, role, stageField].map((field) => field && isRequiredField(jobs, field))).toEqual([true, false, true]);
});

test("a record titled by a relation reads its title from the related record", () => {
  const related = { [org]: { id: org, title: "Halcyon Payments", oneLine: "Halcyon Payments", archived: false } };
  expect(entityTitle(jobs, { values: { employer: org, role: "Backend" }, related })).toBe("Halcyon Payments");
  expect(entityTitle(jobs, { values: { employer: org } })).toBe("");
  expect(entityTitle(people, { values: { name: "Noa" } })).toBe("Noa");
});

test("a duplicate leaves out the fields its type resets, so they take their create default", () => {
  const values = { employer: org, role: "Backend", stage, city };
  expect(duplicateValues(jobs, values)).toEqual({ employer: org, role: "Backend", city });
  expect(duplicateValues(people, { name: "Noa" })).toEqual({ name: "Noa" });
  expect(values).toEqual({ employer: org, role: "Backend", stage, city });
});
