import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, parseCustomFieldCreate, parseCustomFieldPatch, resolveEntityType } from "./custom-fields.js";
import { parseEntityValues } from "./entity-values.js";

const id = (n: number) => `0190a1b2-0000-7000-8000-00000000000${n}`;

const field = (n: number, rest: Partial<CustomFieldDefinition> & Pick<CustomFieldDefinition, "label">) =>
  ({ id: id(n), entityType: "organizations", position: n, showInTable: false, showOnCards: false, showOnCalendar: false, kind: "text", ...rest }) as CustomFieldDefinition;

const salary = field(1, { label: "Salary range" });
const contactNote = field(2, { label: "Salary range", entityType: "contacts" });
const definitions = [salary, contactNote];

const create = (input: unknown) => parseCustomFieldCreate(organizationType, definitions, input);

test("a create needs only a name and a kind, its name trimmed and NUL dropped; Table and Cards start off and settings take their defaults", () => {
  expect(create({ label: "  Work mode ", kind: "text" })).toEqual({
    ok: true,
    value: { label: "Work mode", showInTable: false, showOnCards: false, showOnCalendar: false, kind: "text" },
  });
  expect(create({ label: `Work${String.fromCharCode(0)} mode`, kind: "text" })).toMatchObject({ ok: true, value: { label: "Work mode" } });
  expect(create({ label: "Applied", kind: "date" })).toEqual({
    ok: true,
    value: { label: "Applied", showInTable: false, showOnCards: false, showOnCalendar: false, kind: "date", time: false },
  });
  expect(create({ label: "Score", kind: "number", showInTable: true, showOnCards: true, showOnCalendar: false })).toEqual({
    ok: true,
    value: { label: "Score", showInTable: true, showOnCards: true, showOnCalendar: false, kind: "number", min: null, max: null },
  });
});


test("a create refuses a missing name, a long name and an unknown kind", () => {
  expect(create({ kind: "text" })).toMatchObject({ ok: false, errors: { label: expect.any(String) } });
  expect(create({ label: "x".repeat(81), kind: "text" })).toMatchObject({
    ok: false,
    errors: { label: expect.any(String) },
  });
  expect(create({ label: "Work mode", kind: "singleOption" })).toMatchObject({ ok: false, errors: { kind: expect.any(String) } });
  expect(create("x")).toMatchObject({ ok: false, message: copy.fields.errors.mustBeObject });
});

test("a name may not repeat a built-in or custom field of the same type, ignoring case", () => {
  expect(create({ label: copy.terms.kind.title.one.toLowerCase(), kind: "text" })).toMatchObject({
    ok: false,
    errors: { label: copy.fields.errors.nameTaken },
  });
  expect(create({ label: "SALARY RANGE", kind: "text" })).toMatchObject({
    ok: false,
    errors: { label: expect.any(String) },
  });
  expect(parseCustomFieldCreate(organizationType, [contactNote], { label: "Salary range", kind: "text" }).ok).toBe(true);
});

test("settings belong to their kind", () => {
  expect(create({ label: "Mode", kind: "text", min: 1 })).toMatchObject({ ok: false, errors: { min: copy.fields.errors.unknownSetting("min") } });
  expect(create({ label: "Mode", kind: "text", entityType: "contacts" })).toMatchObject({ ok: false });
});

test("a number range takes numbers or empty ends, min not above max", () => {
  expect(create({ label: "Excitement", kind: "number", min: 1, max: 5 })).toMatchObject({ ok: true, value: { min: 1, max: 5 } });
  expect(create({ label: "Excitement", kind: "number", min: 1, max: null })).toMatchObject({ ok: true, value: { min: 1, max: null } });
  expect(create({ label: "Excitement", kind: "number", min: "1" })).toMatchObject({
    ok: false,
    errors: { min: copy.fields.errors.minNumber },
  });
  expect(create({ label: "Excitement", kind: "number", min: 5, max: 1 })).toMatchObject({
    ok: false,
    errors: { max: expect.any(String) },
  });
});

test("a list field takes a user list id or a new list by name", () => {
  const userList = "0190a1b2-0000-7000-8000-0000000000ff";
  expect(create({ label: "Mode", kind: "list", list: userList })).toMatchObject({ ok: true, value: { list: userList } });
  expect(create({ label: "Mode", kind: "list", list: { new: "  Modes " } })).toMatchObject({ ok: true, value: { list: { new: "Modes" } } });
  expect(create({ label: "Mode", kind: "list", list: { new: " " } })).toMatchObject({ ok: false, errors: { list: expect.any(String) } });
  expect(create({ label: "Mode", kind: "list", list: { new: copy.terms.location.title.many.toLowerCase() } })).toMatchObject({ ok: false, errors: { list: expect.any(String) } });
  expect(create({ label: "Mode", kind: "list", list: { new: "Modes", extra: 1 } })).toMatchObject({ ok: false, errors: { list: expect.any(String) } });
  expect(create({ label: "Mode", kind: "list", list: "moods" })).toMatchObject({ ok: false, errors: { list: expect.any(String) } });
  expect(parseCustomFieldPatch(organizationType, definitions, salary, { kind: "list", list: { new: "Ranges" } })).toMatchObject({
    ok: true,
    value: { id: salary.id, kind: "list", list: { new: "Ranges" }, several: false },
  });
});

test("a list field needs an option list other than the Palette", () => {
  expect(create({ label: "Mode", kind: "list", list: "locations" })).toEqual({
    ok: true,
    value: { label: "Mode", showInTable: false, showOnCards: false, showOnCalendar: false, kind: "list", list: "locations", several: false },
  });
  expect(create({ label: "Mode", kind: "list", list: "locations", several: true })).toMatchObject({ ok: true, value: { several: true } });
  expect(create({ label: "Mode", kind: "list" })).toMatchObject({ ok: false, errors: { list: expect.any(String) } });
  expect(create({ label: "Mode", kind: "list", list: "palette" })).toMatchObject({ ok: false, errors: { list: expect.any(String) } });
  expect(create({ label: "Mode", kind: "list", list: "stages" })).toMatchObject({ ok: false, errors: { list: expect.any(String) } });
  expect(create({ label: "Mode", kind: "list", list: "locations", several: "yes" })).toMatchObject({
    ok: false,
    errors: { several: expect.any(String) },
  });
});

test("a relation field needs a target record type", () => {
  expect(create({ label: "Referrer", kind: "relation", target: "contacts" })).toEqual({
    ok: true,
    value: { label: "Referrer", showInTable: false, showOnCards: false, showOnCalendar: false, kind: "relation", target: "contacts", several: false },
  });
  expect(create({ label: "Referrer", kind: "relation", target: "nope" })).toMatchObject({
    ok: false,
    errors: { target: copy.server.pickRecordTypeError },
  });
});

const patch = (current: CustomFieldDefinition, input: unknown) => parseCustomFieldPatch(organizationType, definitions, current, input);

test("a patch changes only what it names", () => {
  expect(patch(salary, { showInTable: true })).toEqual({ ok: true, value: { ...salary, showInTable: true } });
  expect(patch(salary, { showOnCards: true })).toEqual({ ok: true, value: { ...salary, showOnCards: true } });
  expect(patch(salary, { showOnCalendar: true })).toEqual({ ok: true, value: { ...salary, showOnCalendar: true } });
  expect(patch(salary, {})).toEqual({ ok: true, value: salary });
});

test("Show on Calendar is off unless asked, and must be on or off", () => {
  expect(create({ label: "Due", kind: "date" })).toMatchObject({ ok: true, value: { showOnCalendar: false } });
  expect(create({ label: "Due", kind: "date", showOnCalendar: true })).toMatchObject({ ok: true, value: { showOnCalendar: true } });
  expect(create({ label: "Due", kind: "date", showOnCalendar: "on" })).toMatchObject({ ok: false, errors: { showOnCalendar: copy.fields.errors.showOnCalendarOnOff } });
  expect(patch(salary, { showOnCalendar: null })).toMatchObject({ ok: false, errors: { showOnCalendar: copy.fields.errors.showOnCalendarOnOff } });
});

test("Show in Table and Show on Cards must each be on or off", () => {
  expect(create({ label: "Score", kind: "text", showOnCards: "yes" })).toMatchObject({ ok: false, errors: { showOnCards: copy.fields.errors.showOnCardsOnOff } });
  expect(patch(salary, { showOnCards: 1 })).toMatchObject({ ok: false, errors: { showOnCards: copy.fields.errors.showOnCardsOnOff } });
  expect(patch(salary, { showInTable: null })).toMatchObject({ ok: false, errors: { showInTable: copy.fields.errors.showInTableOnOff } });
});

test("a field can be renamed to its own name in another case, but not to another field's", () => {
  expect(patch(salary, { label: "salary Range" })).toEqual({ ok: true, value: { ...salary, label: "salary Range" } });
  expect(patch(salary, { label: copy.records.fields.name })).toMatchObject({ ok: false, errors: { label: copy.fields.errors.nameTaken } });
});

test("a patch keeps settings of an unchanged kind and resets them for a new kind", () => {
  const score = field(3, { label: "Score", kind: "number", min: 1, max: 5 });
  expect(patch(score, { max: 10 })).toEqual({ ok: true, value: { ...score, max: 10 } });
  expect(patch(score, { max: 0 })).toMatchObject({ ok: false, errors: { max: expect.any(String) } });
  expect(patch(score, { kind: "number" })).toEqual({ ok: true, value: score });
  expect(patch(score, { kind: "text" })).toEqual({
    ok: true,
    value: { id: score.id, entityType: "organizations", position: 3, label: "Score", showInTable: false, showOnCards: false, showOnCalendar: false, kind: "text" },
  });
  expect(patch(score, { kind: "list" })).toMatchObject({ ok: false, errors: { list: expect.any(String) } });
  expect(patch(score, { time: true })).toMatchObject({ ok: false, errors: { time: copy.fields.errors.unknownSetting("time") } });
});

const mode = field(5, { label: "Mode", kind: "list", list: "locations", several: false });
const tags = field(4, { label: "Tags", kind: "list", list: "contact-kinds", several: true });
const score = field(6, { label: "Score", kind: "number", min: 0, max: null });
const met = field(7, { label: "Met", kind: "date", time: true });
const referrer = field(8, { label: "Referrer", kind: "relation", target: "contacts", several: false });
const site = field(9, { label: "Careers page", kind: "url", position: 0 });

test("resolving puts custom fields after built-ins, ordered by position, keyed by id", () => {
  const resolved = resolveEntityType(organizationType, [mode, contactNote, salary, tags, score, met, referrer, site]);
  expect(resolved.fields.map((f) => f.key)).toEqual([
    ...organizationType.fields.map((f) => f.key),
    site.id,
    salary.id,
    tags.id,
    mode.id,
    score.id,
    met.id,
    referrer.id,
  ]);
  expect(resolved.fields[0]).toEqual({ ...organizationType.fields[0], custom: null });
  expect(resolved.fields.slice(organizationType.fields.length)).toEqual([
    { key: site.id, label: "Careers page", kind: "url", custom: site },
    { key: salary.id, label: "Salary range", kind: "text", custom: salary },
    { key: tags.id, label: "Tags", kind: "multiOption", list: "contact-kinds", custom: tags },
    { key: mode.id, label: "Mode", kind: "singleOption", list: "locations", custom: mode },
    { key: score.id, label: "Score", kind: "number", min: 0, custom: score },
    { key: met.id, label: "Met", kind: "date", time: true, custom: met },
    { key: referrer.id, label: "Referrer", kind: "relation", target: "contacts", several: false, custom: referrer },
  ]);
});

test("custom text-like and list fields are searchable", () => {
  const resolved = resolveEntityType(organizationType, [salary, site, mode, score]);
  expect(resolved.searchable).toEqual([...organizationType.searchable, site.id, salary.id, mode.id]);
});

test("a resolved type validates a relation value as a record id or a list of them", () => {
  const people = field(0, { label: "People", kind: "relation", target: "contacts", several: true });
  const record = "0190a1b2-0000-7000-8000-000000000001";
  const resolved = resolveEntityType(organizationType, [referrer, people]);
  expect(parseEntityValues(resolved, { [referrer.id]: record, [people.id]: [record] }, "update")).toEqual({
    ok: true,
    value: { [referrer.id]: record, [people.id]: [record] },
  });
  expect(parseEntityValues(resolved, { [referrer.id]: [record] }, "update")).toMatchObject({ ok: false });
  expect(parseEntityValues(resolved, { [people.id]: record }, "update")).toMatchObject({ ok: false });
  expect(parseEntityValues(resolved, { [people.id]: [record, record] }, "update")).toMatchObject({ ok: false });
  expect(parseEntityValues(resolved, { [referrer.id]: "Ada" }, "update")).toMatchObject({ ok: false });
  expect(parseEntityValues(resolved, { name: "Acme" }, "create")).toMatchObject({ ok: true, value: { [referrer.id]: null, [people.id]: [] } });
});

test("a resolved type validates custom values by id, with their range", () => {
  const resolved = resolveEntityType(organizationType, [score]);
  expect(parseEntityValues(resolved, { [score.id]: 3 }, "update")).toEqual({ ok: true, value: { [score.id]: 3 } });
  expect(parseEntityValues(resolved, { [score.id]: -1 }, "update")).toMatchObject({
    ok: false,
    errors: { [score.id]: copy.fields.value.atLeast("Score", 0) },
  });
});

test("a salary field has no settings and resolves to the salary kind, parsed as a built-in salary is", () => {
  expect(create({ label: "Pay", kind: "salary" })).toEqual({ ok: true, value: { label: "Pay", showInTable: false, showOnCards: false, showOnCalendar: false, kind: "salary" } });
  expect(create({ label: "Pay", kind: "salary", min: 1 })).toMatchObject({ ok: false, errors: { min: copy.fields.errors.unknownSetting("min") } });
  const pay = field(3, { label: "Pay", kind: "salary" });
  const resolved = resolveEntityType(organizationType, [pay]);
  expect(resolved.fields.at(-1)).toMatchObject({ key: pay.id, label: "Pay", kind: "salary" });
  expect(parseEntityValues(resolved, { [pay.id]: { amount: 165000, period: "year" } }, "update")).toEqual({
    ok: true,
    value: { [pay.id]: { amount: 165000, period: "year" } },
  });
  expect(parseEntityValues(resolved, { [pay.id]: { amount: 1, period: "week" } }, "update")).toMatchObject({ ok: false });
});

