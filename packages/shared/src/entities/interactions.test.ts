import { describe, expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { entityTitle, type EntityValues, parseEntityValues, type RelatedRecord } from "../fields/entity-values.js";
import { interactionKinds } from "../fixed-lists.js";
import { applicationType } from "./applications.js";
import { contactType } from "./contacts.js";
import { interactionName, interactionType } from "./interactions.js";

const id = (n: number) => `0190a1b2-0000-7000-8000-${String(n).padStart(12, "0")}`;
const links = ["contacts", "applications", "organizations"] as const;
const label = (key: string) => interactionType.fields.find((field) => field.key === key)?.label ?? key;

describe("logging an Interaction", () => {
  test("is refused with no Contact, Application or Organization, at the first of them", () => {
    const result = parseEntityValues(interactionType, {}, "create");
    expect(result).toMatchObject({ ok: false, errors: { contacts: copy.records.interactions.linkRequired } });
    expect(Object.keys(result.ok ? {} : result.errors)).toEqual(["contacts"]);
  });

  test("is refused when every link is sent empty", () => {
    expect(parseEntityValues(interactionType, { contacts: [], applications: [], organizations: [] }, "create")).toMatchObject({
      ok: false,
      errors: { contacts: copy.records.interactions.linkRequired },
    });
  });

  test.each(links)("passes with only %s linked, leaving Type, Direction and Date for the api to start", (key) => {
    const result = parseEntityValues(interactionType, { [key]: [id(1)] }, "create");
    expect(result.ok).toBe(true);
    const value = result.ok ? result.value : {};
    expect(value[key]).toEqual([id(1)]);
    expect(value).toMatchObject({ kind: null, direction: null, occurredAt: null });
  });

  test("an edit that names no link is left to the api, which knows the record", () => {
    expect(parseEntityValues(interactionType, { kind: "call" }, "update")).toEqual({ ok: true, value: { kind: "call" } });
  });

  test("Type and Direction can't be cleared on an edit", () => {
    expect(parseEntityValues(interactionType, { kind: null, direction: "" }, "update")).toMatchObject({
      ok: false,
      errors: { kind: copy.fields.value.required(label("kind")), direction: copy.fields.value.required(label("direction")) },
    });
  });
});

describe("computed fields", () => {
  test("the name is refused when sent with a value and ignored when sent empty", () => {
    expect(parseEntityValues(interactionType, { contacts: [id(1)], title: "Coffee" }, "create")).toMatchObject({
      ok: false,
      errors: { title: copy.fields.value.computed(label("title")) },
    });
    const empty = parseEntityValues(interactionType, { contacts: [id(1)], title: null }, "create");
    expect(empty.ok).toBe(true);
    expect(empty.ok && Object.hasOwn(empty.value, "title")).toBe(false);
  });

  test.each([contactType, applicationType])("$slug Last Contact is refused with a value and ignored when empty", (type) => {
    const lastContact = type.fields.find((field) => field.key === "lastContact");
    expect(lastContact?.computed).toBe(true);
    const sent = parseEntityValues(type, { lastContact: "2026-11-01T10:00:00.000Z" }, "update");
    expect(sent).toMatchObject({ ok: false, errors: { lastContact: copy.fields.value.computed(lastContact?.label ?? "") } });
    expect(parseEntityValues(type, { lastContact: null }, "update")).toEqual({ ok: true, value: {} });
  });
});

describe("an Interaction's name", () => {
  const lena: RelatedRecord = { id: id(1), title: "Lena Hartmann", oneLine: "Lena Hartmann", archived: false };
  const amit: RelatedRecord = { id: id(2), title: "Amit Levi", oneLine: "Amit Levi", archived: false };
  const noa: RelatedRecord = { id: id(3), title: "Noa Cohen", oneLine: "Noa Cohen", archived: false };
  const halcyon: RelatedRecord = { id: id(4), title: "Halcyon", oneLine: "Halcyon · Engineer", archived: false };
  const acme: RelatedRecord = { id: id(5), title: "Acme", oneLine: "Acme", archived: false };
  const related = Object.fromEntries([lena, amit, noa, halcyon, acme].map((record) => [record.id, record]));
  const name = (values: EntityValues) =>
    entityTitle(interactionType, { values: { kind: "message", direction: "outgoing", contacts: [], applications: [], organizations: [], ...values }, related });

  test("names its Contacts, in a different way for each direction of a message", () => {
    const outgoing = name({ contacts: [lena.id] });
    const incoming = name({ contacts: [lena.id], direction: "incoming" });
    expect(outgoing).toContain(lena.title);
    expect(incoming).toContain(lena.title);
    expect(outgoing).not.toBe(incoming);
  });

  test.each(["call", "meeting"])("a %s reads the same whichever side started it", (kind) => {
    expect(name({ kind, contacts: [lena.id] })).toBe(name({ kind, direction: "incoming", contacts: [lena.id] }));
  });

  test("each kind names itself", () => {
    const names = interactionKinds.values.map(({ value }) => name({ kind: value, contacts: [lena.id] }));
    expect(new Set(names).size).toBe(interactionKinds.values.length);
    for (const [index, entry] of interactionKinds.values.entries()) expect(names[index]?.startsWith(entry.label)).toBe(true);
  });

  test("with no Contact it names its Applications by their one-line names, then its Organizations", () => {
    expect(name({ applications: [halcyon.id], organizations: [acme.id] })).toContain(halcyon.oneLine);
    expect(name({ applications: [halcyon.id], organizations: [acme.id] })).not.toContain(acme.title);
    expect(name({ organizations: [acme.id] })).toContain(acme.title);
    expect(name({ contacts: [lena.id], applications: [halcyon.id] })).not.toContain(halcyon.title);
  });

  test("with no links it is the kind alone", () => {
    expect(name({ kind: "call" })).toBe(copy.optionLists.fixed.interactionKinds.call);
  });

  test("names two Contacts and counts the rest", () => {
    const three = name({ contacts: [lena.id, amit.id, noa.id] });
    expect(three).toContain(lena.title);
    expect(three).toContain(amit.title);
    expect(three).not.toContain(noa.title);
    expect(three).toBe(copy.records.interactions.name("message", "outgoing", [lena.title, amit.title, noa.title]));
    expect(name({ contacts: [lena.id, amit.id] })).toContain(amit.title);
  });

  test("a name the related records do not hold yet is left out", () => {
    expect(name({ contacts: [id(99)] })).toBe(name({}));
  });

  test("on a record's own page it leaves that record out and names only the others", () => {
    const shown = (values: EntityValues, leaveOut: string) =>
      interactionName({ values: { kind: "call", direction: "outgoing", contacts: [], applications: [], organizations: [], ...values }, related }, leaveOut);
    expect(shown({ contacts: [lena.id] }, lena.id)).toBe(copy.optionLists.fixed.interactionKinds.call);
    expect(shown({ contacts: [lena.id, amit.id] }, lena.id)).toBe(name({ kind: "call", contacts: [amit.id] }));
    expect(shown({ contacts: [lena.id], applications: [halcyon.id] }, lena.id)).toBe(name({ kind: "call", applications: [halcyon.id] }));
    expect(shown({ contacts: [lena.id] }, acme.id)).toBe(name({ kind: "call", contacts: [lena.id] }));
  });
});
