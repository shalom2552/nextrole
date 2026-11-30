import { applicationType, contactType, copy, defineLink, type EntityRecord, type LinkRowOf, type LinkWithSidesOf, type Option, organizationKindsList } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { countStatements, createTestApp, optionNamed, type TestApp } from "../test-app.js";
import { linkTable } from "./table.js";

const fixture = defineLink({ slug: "person-openings", sides: { person: contactType, opening: applicationType }, roleList: organizationKindsList });
const personOpenings = linkTable(fixture);
const url = "/api/links/person-openings";

type Side = "person" | "opening";

let testApp: TestApp;
let kinds: Option[];

beforeAll(async () => {
  testApp = await createTestApp({ schema: { personOpenings }, links: [{ link: fixture, table: personOpenings }] });
  kinds = (await request("GET", "/api/option-lists/organization-kinds")).json();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(contacts);
    await tx.delete(organizations);
  });
});

function request(method: "GET" | "POST" | "PATCH" | "DELETE", path: string, payload?: object) {
  return testApp.app.inject({ method, url: path, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function link(body: object): Promise<{ data: LinkWithSidesOf<Side>; change: { id: string; label: string } }> {
  const response = await request("POST", url, body);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

async function linksOf(side: Side, id: string): Promise<LinkRowOf<Side>[]> {
  const response = await request("GET", `${url}?${side}=${id}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

const undoLatest = async () => expect((await request("POST", "/api/changes/undo-latest")).statusCode).toBe(200);

async function pair() {
  const dana = await create("contacts", { name: "Dana" });
  const acme = await create("organizations", { name: "Acme" });
  const opening = await create("applications", { organization: acme.id, role: await optionNamed(testApp, "roles", "Engineer") });
  return { dana, opening };
}

test("a declared link reads from both sides by its own side names, an Application named by its Organization", async () => {
  const { dana, opening } = await pair();
  const kind = kinds[0] as Option;
  const { data, change } = await link({ personId: dana.id, openingId: opening.id, roleId: kind.id });

  expect(change.label).toBe(copy.changes.linked("Dana", "Acme · Engineer"));
  expect(data).toMatchObject({ personId: dana.id, openingId: opening.id, role: { id: kind.id, name: kind.name } });
  expect((await linksOf("person", dana.id))[0]?.other).toMatchObject({ id: opening.id, title: "Acme", oneLine: "Acme · Engineer", subtitle: "Engineer" });
  expect((await linksOf("opening", opening.id))[0]?.other).toMatchObject({ id: dana.id, title: "Dana", subtitle: null });
  expect((await request("GET", url)).json().message).toBe(copy.server.links.oneSideError(["person", "opening"]));
});

test("a side named by a relation cannot be created inline; the other side can", async () => {
  const { dana, opening } = await pair();

  const refused = await request("POST", url, { personId: dana.id, newOpening: { name: "Acme" } });
  expect(refused.statusCode).toBe(400);
  expect(refused.json().message).toBe(copy.records.links.sideExistingError(copy.terms.application.title.one));

  const { data } = await link({ newPerson: { name: "Ron" }, openingId: opening.id });
  expect(data.person).toMatchObject({ id: data.personId, title: "Ron", subtitle: null });
});

test("the role comes from the link's own list, and its edit is labeled by that list", async () => {
  const { dana, opening } = await pair();
  const [first, second] = kinds as [Option, Option];
  const { data } = await link({ personId: dana.id, openingId: opening.id, roleId: first.id });

  const changed = await request("PATCH", `${url}/${data.id}`, { roleId: second.id });
  expect(changed.statusCode, changed.body).toBe(200);
  expect(changed.json().change.label).toBe(copy.changes.linkChanged(copy.terms.organizationKind, "Dana", "Acme · Engineer"));
  expect((await linksOf("person", dana.id))[0]?.role).toEqual({ id: second.id, name: second.name });
  expect((await request("PATCH", `${url}/${data.id}`, { roleId: "x" })).json().message).toBe(copy.records.links.roleOptionError(copy.terms.organizationKind));
  expect((await request("GET", `/api/option-lists/organization-kinds/${second.id}/usages`)).json()).toMatchObject({ records: 0, links: 1 });
});

test("a pair links once, and deleting either side takes the link in an undoable change", async () => {
  const { dana, opening } = await pair();
  const { data } = await link({ personId: dana.id, openingId: opening.id });

  const again = await request("POST", url, { personId: dana.id, openingId: opening.id });
  expect(again.statusCode).toBe(409);
  expect(again.json().message).toBe(copy.server.links.alreadyLinkedError);

  expect((await request("DELETE", `/api/entities/applications/${opening.id}`)).statusCode).toBe(200);
  expect(await linksOf("person", dana.id)).toEqual([]);
  await undoLatest();
  expect((await linksOf("person", dana.id)).map((row) => row.id)).toEqual([data.id]);

  const removed = await request("DELETE", `${url}/${data.id}`);
  expect(removed.json().change.label).toBe(copy.changes.unlinked("Dana", "Acme · Engineer"));
  expect(await linksOf("opening", opening.id)).toEqual([]);
});

test("reading a side's links checks the record with one statement, not a whole record read", async () => {
  const { dana, opening } = await pair();
  await link({ personId: dana.id, openingId: opening.id });

  const person = await countStatements(() => request("GET", `${url}?person=${dana.id}`));
  const openingSide = await countStatements(() => request("GET", `${url}?opening=${opening.id}`));

  expect({ person, opening: openingSide }).toEqual({ person: 10, opening: 6 });
});
