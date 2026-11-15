import type { EntityRecord, Option } from "@jobtracker/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, contactsKindsLinks, contactsMethodsValues, customFieldDefinitions } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let kinds: Option[];
let methodKinds: Option[];
let telAviv: string;

beforeAll(async () => {
  testApp = await createTestApp();
  kinds = await list("contact-kinds");
  methodKinds = await list("contact-method-kinds");
  telAviv = (await request("POST", "/api/option-lists/locations", { name: "Tel Aviv" })).json().data.id;
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(contacts);
    await tx.delete(customFieldDefinitions);
  });
});

function request(method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

async function list(slug: string): Promise<Option[]> {
  return (await request("GET", `/api/option-lists/${slug}`)).json();
}

function idOf(options: Option[], name: string): string {
  const found = options.find((option) => option.name === name);
  if (!found) throw new Error(`no option ${name}`);
  return found.id;
}

const contactKindId = (name: string) => idOf(kinds, name);
const kindId = (name: string) => idOf(methodKinds, name);

const paragraph = (text: string) => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });

async function create(values: object): Promise<EntityRecord> {
  const response = await request("POST", "/api/entities/contacts", values);
  expect(response.statusCode).toBe(200);
  return response.json().data;
}

async function get(id: string): Promise<EntityRecord> {
  return (await request("GET", `/api/entities/contacts/${id}`)).json();
}

type Row = { id?: string; option: string; value: string };

async function methodsOf(id: string): Promise<Required<Row>[]> {
  return (await get(id)).values.methods as Required<Row>[];
}

async function withMethods(): Promise<{ contact: EntityRecord; rows: Required<Row>[] }> {
  const contact = await create({
    name: "Dana",
    methods: [
      { option: kindId("LinkedIn"), value: "linkedin.com/in/dana" },
      { option: kindId("WhatsApp"), value: "+972 50 123 4567" },
      { option: kindId("GitHub"), value: "dana-dev" },
    ],
  });
  return { contact, rows: await methodsOf(contact.id) };
}

test("both Contact lists start with the defaults", () => {
  expect(kinds.map((option) => option.name)).toEqual(["Friend", "Recruiter", "HR", "Engineer", "Hiring manager"]);
  expect(methodKinds.map((option) => option.name)).toEqual(["LinkedIn", "WhatsApp", "GitHub", "Website"]);
  expect(new Set(kinds.map((option) => option.color)).size).toBe(kinds.length);
  expect(new Set(methodKinds.map((option) => option.color)).size).toBe(methodKinds.length);
});

test("creating a Contact stores every field, keeps method order, and is one undoable change", async () => {
  const response = await request("POST", "/api/entities/contacts", {
    name: "Dana Levi",
    kinds: [contactKindId("Recruiter"), contactKindId("Friend")],
    email: "dana@example.com",
    phone: "+972 50 123 4567",
    location: telAviv,
    methods: [
      { option: kindId("WhatsApp"), value: "+972 50 123 4567" },
      { option: kindId("LinkedIn"), value: "linkedin.com/in/dana" },
    ],
    notes: paragraph("Met at the meetup"),
  });

  expect(response.statusCode).toBe(200);
  const { data, change } = response.json();
  expect(change).toEqual({ id: expect.any(String), label: 'Added Contact “Dana Levi”' });
  expect(data.values).toEqual({
    name: "Dana Levi",
    kinds: expect.arrayContaining([contactKindId("Recruiter"), contactKindId("Friend")]),
    email: "dana@example.com",
    phone: "+972 50 123 4567",
    location: telAviv,
    methods: [
      { id: expect.any(String), option: kindId("WhatsApp"), value: "+972 50 123 4567" },
      { id: expect.any(String), option: kindId("LinkedIn"), value: "linkedin.com/in/dana" },
    ],
    notes: paragraph("Met at the meetup"),
  });
  expect(data.values.kinds).toHaveLength(2);
  expect(await get(data.id)).toEqual(data);

  await request("POST", `/api/changes/${change.id}/undo`);
  expect((await request("GET", `/api/entities/contacts/${data.id}`)).statusCode).toBe(404);
});

test("a Contact with no methods or kinds reads as empty lists", async () => {
  const contact = await create({ name: "Solo" });

  expect(contact.values).toMatchObject({ kinds: [], methods: [], email: null, phone: null });
});

test("a patch of methods edits, reorders, removes and adds rows, keeping ids of kept rows", async () => {
  const { contact, rows } = await withMethods();
  const [linkedin, whatsapp, github] = rows as [Required<Row>, Required<Row>, Required<Row>];

  const response = await request("PATCH", `/api/entities/contacts/${contact.id}`, {
    methods: [
      { id: github.id, option: github.option, value: "dana-dev" },
      { id: linkedin.id, option: linkedin.option, value: "linkedin.com/in/dana-levi" },
      { option: kindId("Website"), value: "dana.dev" },
    ],
  });

  expect(response.statusCode).toBe(200);
  const after = await methodsOf(contact.id);
  expect(after).toEqual([
    { id: github.id, option: github.option, value: "dana-dev" },
    { id: linkedin.id, option: linkedin.option, value: "linkedin.com/in/dana-levi" },
    { id: expect.any(String), option: kindId("Website"), value: "dana.dev" },
  ]);
  expect(after.map((row) => row.id)).not.toContain(whatsapp.id);
  expect(after[2]?.id).not.toBe(whatsapp.id);
});

test("a patch naming a row the Contact does not have is refused and changes nothing", async () => {
  const { contact, rows } = await withMethods();
  const other = await create({ name: "Avi", methods: [{ option: kindId("GitHub"), value: "avi-dev" }] });
  const otherRows = await methodsOf(other.id);
  const [linkedin] = rows as [Required<Row>];

  for (const id of ["0190a1b2-0000-7000-8000-000000000002", otherRows[0]?.id]) {
    const response = await request("PATCH", `/api/entities/contacts/${contact.id}`, {
      methods: [{ id: linkedin.id, option: linkedin.option, value: "changed" }, { id, option: kindId("Website"), value: "dana.dev" }],
    });

    expect(response.statusCode).toBe(409);
    expect(response.json().message).toBe("A row was removed since this page was loaded. Reload and try again.");
  }
  expect(await methodsOf(contact.id)).toEqual(rows);
  expect(await methodsOf(other.id)).toEqual(otherRows);
});

test("a patch without methods leaves them alone", async () => {
  const { contact, rows } = await withMethods();

  await request("PATCH", `/api/entities/contacts/${contact.id}`, { name: "Dana L." });

  expect(await methodsOf(contact.id)).toEqual(rows);
});

test("a patch of methods undoes to the previous rows", async () => {
  const { contact, rows } = await withMethods();
  const patch = await request("PATCH", `/api/entities/contacts/${contact.id}`, {
    methods: [{ id: rows[2]?.id, option: rows[2]?.option, value: "changed" }, { option: kindId("Website"), value: "dana.dev" }],
  });
  expect(patch.statusCode).toBe(200);
  expect(await methodsOf(contact.id)).toHaveLength(2);

  const undo = await request("POST", "/api/changes/undo-latest");

  expect(undo.statusCode).toBe(200);
  expect(await methodsOf(contact.id)).toEqual(rows);
});

test("an invalid email, phone or method is refused with a message per field", async () => {
  const response = await request("POST", "/api/entities/contacts", {
    name: "Bad",
    email: "not-an-email",
    phone: "abc",
    methods: [{ option: kindId("GitHub"), value: "  " }],
  });

  expect(response.statusCode).toBe(400);
  expect(response.json().errors).toEqual({
    email: "Email must be an email address.",
    phone: "Phone must be a phone number.",
    methods: "Contact methods needs a value on every row.",
  });

  const noKind = await request("POST", "/api/entities/contacts", { name: "Bad", methods: [{ option: "nope", value: "x" }] });
  expect(noKind.statusCode).toBe(400);
  expect(noKind.json().errors).toEqual({ methods: "Contact methods needs an option on every row." });
});

test("a method kind deleted since the page loaded is refused", async () => {
  const response = await request("POST", "/api/entities/contacts", {
    name: "Late",
    methods: [{ option: "0190a1b2-0000-7000-8000-000000000001", value: "x" }],
  });

  expect(response.statusCode).toBe(409);
});

test("deleting a Contact removes its methods and kind links; undo brings them back", async () => {
  const contact = await create({
    name: "Dana",
    kinds: [contactKindId("HR")],
    methods: [{ option: kindId("GitHub"), value: "dana-dev" }],
  });
  const counts = async () => ({
    links: (await testApp.database.db.select().from(contactsKindsLinks)).length,
    methods: (await testApp.database.db.select().from(contactsMethodsValues)).length,
  });
  expect(await counts()).toEqual({ links: 1, methods: 1 });

  const response = await request("DELETE", `/api/entities/contacts/${contact.id}`);

  expect(response.statusCode).toBe(200);
  expect(await counts()).toEqual({ links: 0, methods: 0 });

  await request("POST", `/api/changes/${response.json().change.id}/undo`);
  expect(await counts()).toEqual({ links: 1, methods: 1 });
  expect(await get(contact.id)).toEqual(contact);
});

test("deleting a method kind with a replacement moves the rows", async () => {
  const { contact, rows } = await withMethods();
  const website = methodKinds.find((option) => option.name === "Website") as Option;
  const github = methodKinds.find((option) => option.name === "GitHub") as Option;
  const kept = methodKinds.filter((option) => option.id !== github.id);

  const refused = await request("PUT", "/api/option-lists/contact-method-kinds", { options: kept, deleted: [github.id], replacements: {} });
  expect(refused.statusCode).toBe(409);

  const response = await request("PUT", "/api/option-lists/contact-method-kinds", {
    options: kept,
    deleted: [github.id],
    replacements: { [github.id]: website.id },
  });

  expect(response.statusCode).toBe(200);
  expect(await methodsOf(contact.id)).toEqual([rows[0], rows[1], { ...rows[2], option: website.id }]);
});

test("references of a Contact with methods and kinds is zero", async () => {
  const contact = await create({
    name: "Dana",
    kinds: [contactKindId("Engineer")],
    methods: [{ option: kindId("LinkedIn"), value: "linkedin.com/in/dana" }],
  });

  const response = await request("GET", `/api/entities/contacts/${contact.id}/references`);

  expect(response.json()).toEqual({ count: 0 });
});
