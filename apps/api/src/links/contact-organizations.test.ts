import {
  contactOrganizationsLink,
  copy,
  type EntityRecord,
  type LinkRowOf,
  type LinkSideOf,
  type LinkWithSidesOf,
  linkRowOnSide,
  type Option,
} from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { contacts, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, type TestApp, whileHeld } from "../test-app.js";

type Side = LinkSideOf<typeof contactOrganizationsLink>;

let testApp: TestApp;
let orgKinds: Option[];
let contactKinds: Option[];
let roles: Option[];

beforeAll(async () => {
  testApp = await createTestApp();
  orgKinds = (await request("GET", "/api/option-lists/organization-kinds")).json();
  contactKinds = (await request("GET", "/api/option-lists/contact-kinds")).json();
  roles = (await request("GET", "/api/option-lists/roles")).json();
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

const url = "/api/links/contact-organizations";

function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, payload?: object) {
  return testApp.app.inject({ method, url: path, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode).toBe(200);
  return response.json().data;
}

async function link(body: object): Promise<{ data: LinkWithSidesOf<Side>; change: { id: string; label: string } }> {
  const response = await request("POST", url, body);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

async function linksOf(side: "contact" | "organization", id: string): Promise<LinkRowOf<Side>[]> {
  const response = await request("GET", `${url}?${side}=${id}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

async function undo(changeId: string) {
  expect((await request("POST", `/api/changes/${changeId}/undo`)).statusCode).toBe(200);
}

const undoLatest = async () => expect((await request("POST", "/api/changes/undo-latest")).statusCode).toBe(200);

async function pair() {
  const kind = orgKinds[0] as Option;
  const danaKind = contactKinds[0] as Option;
  const dana = await create("contacts", { name: "Dana", kind: danaKind.id });
  const acme = await create("organizations", { name: "Acme", kind: kind.id });
  return { dana, acme, kind, danaKind };
}

test("a link reads from both sides with the other side's title and first fact", async () => {
  const { dana, acme, kind, danaKind } = await pair();
  const role = roles[0] as Option;
  const { data, change } = await link({ contactId: dana.id, organizationId: acme.id, roleId: role.id });

  expect(change.label).toBe(copy.changes.linked("Dana", "Acme"));
  expect(data).toMatchObject({ id: expect.any(String), contactId: dana.id, organizationId: acme.id, role: { id: role.id, name: role.name } });
  expect(await linksOf("contact", dana.id)).toEqual([linkRowOnSide(contactOrganizationsLink, "contact", data)]);
  expect(await linksOf("organization", acme.id)).toEqual([linkRowOnSide(contactOrganizationsLink, "organization", data)]);
  expect(linkRowOnSide(contactOrganizationsLink, "contact", data).other).toMatchObject({ id: acme.id, title: "Acme", subtitle: kind.name });
  expect(linkRowOnSide(contactOrganizationsLink, "organization", data).other).toMatchObject({ id: dana.id, title: "Dana", subtitle: danaKind.name });
});

test("the subtitle is null when the first fact is empty", async () => {
  const dana = await create("contacts", { name: "Dana" });
  const acme = await create("organizations", { name: "Acme" });
  await link({ contactId: dana.id, organizationId: acme.id });

  expect((await linksOf("contact", dana.id))[0]?.other.subtitle).toBeNull();
  expect((await linksOf("organization", acme.id))[0]?.other.subtitle).toBeNull();
});

test("links sort by the other side's title", async () => {
  const { dana, acme } = await pair();
  const globex = await create("organizations", { name: "globex" });
  const initech = await create("organizations", { name: "Initech" });
  await link({ contactId: dana.id, organizationId: initech.id });
  await link({ contactId: dana.id, organizationId: globex.id });
  await link({ contactId: dana.id, organizationId: acme.id });

  expect((await linksOf("contact", dana.id)).map((row) => row.other.title)).toEqual(["Acme", "globex", "Initech"]);
});

test("either side can be created inline, in the same undoable change", async () => {
  const { dana, acme } = await pair();
  const { data, change } = await link({ contactId: dana.id, newOrganization: { name: "Initech" } });
  expect(change.label).toBe(copy.changes.linked("Dana", "Initech"));

  const orgs: EntityRecord[] = (await request("GET", "/api/entities/organizations")).json();
  expect(orgs.find((org) => org.values.name === "Initech")?.id).toBe(data.organizationId);

  const second = await link({ newContact: { name: "Ron" }, organizationId: acme.id });
  expect((await linksOf("organization", acme.id))[0]?.other).toMatchObject({ id: second.data.contactId, title: "Ron", subtitle: null });

  await undo(change.id);
  expect((await request("GET", `/api/entities/organizations/${data.organizationId}`)).statusCode).toBe(404);
  expect(await linksOf("contact", dana.id)).toEqual([]);
});

test("a Contact links to an Organization once", async () => {
  const { dana, acme } = await pair();
  await link({ contactId: dana.id, organizationId: acme.id });

  const again = await request("POST", url, { contactId: dana.id, organizationId: acme.id, roleId: (roles[0] as Option).id });
  expect(again.statusCode).toBe(409);
  expect(again.json().message).toBe(copy.server.links.alreadyLinkedError("Dana", "Acme"));
  expect(await linksOf("contact", dana.id)).toHaveLength(1);
});

test("a patch edits the role and undoes", async () => {
  const { dana, acme } = await pair();
  const [engineer, other] = roles as [Option, Option];
  const { contact, organization, ...data } = (await link({ contactId: dana.id, organizationId: acme.id, roleId: engineer.id })).data;

  const changed = await request("PATCH", `${url}/${data.id}`, { roleId: other.id });
  expect(changed.statusCode, changed.body).toBe(200);
  expect(changed.json().data).toEqual({ ...data, role: { id: other.id, name: other.name } });

  const response = await request("PATCH", `${url}/${data.id}`, { roleId: null });
  expect(response.statusCode, response.body).toBe(200);
  const patched = response.json();
  expect(patched.change.label).toBe(copy.changes.linkChanged(copy.terms.role, "Dana", "Acme"));
  expect(patched.data).toEqual({ ...data, role: null });

  const bad = await request("PATCH", `${url}/${data.id}`, { roleId: "Lead" });
  expect(bad.statusCode).toBe(400);
  expect(bad.json()).toEqual({ message: copy.records.links.roleOptionError(copy.terms.role) });

  await undo(patched.change.id);
  expect((await linksOf("contact", dana.id))[0]?.role).toEqual({ id: other.id, name: other.name });
});

test("a role in use counts as a usage, and deleting it moves its links to the replacement", async () => {
  const { dana, acme } = await pair();
  const added = await request("POST", "/api/option-lists/roles", { name: "Temp role" });
  expect(added.statusCode, added.body).toBe(200);
  const temp: Option = added.json().data;
  const keep = roles[0] as Option;
  await link({ contactId: dana.id, organizationId: acme.id, roleId: temp.id });

  expect((await request("GET", `/api/option-lists/roles/${temp.id}/usages`)).json()).toEqual({ records: 0, links: 1, clearable: true });
  const all: Option[] = (await request("GET", "/api/option-lists/roles")).json();
  const kept = all.filter((option) => option.id !== temp.id);

  const refused = await request("PUT", "/api/option-lists/roles", { options: kept, deleted: [temp.id], replacements: {} });
  expect(refused.statusCode).toBe(409);

  const saved = await request("PUT", "/api/option-lists/roles", { options: kept, deleted: [temp.id], replacements: { [temp.id]: keep.id } });
  expect(saved.statusCode, saved.body).toBe(200);
  expect((await linksOf("contact", dana.id))[0]?.role).toEqual({ id: keep.id, name: keep.name });
});

test("a Role an Application and a link both use counts and clears each by what it is", async () => {
  const { dana, acme } = await pair();
  const temp: Option = (await request("POST", "/api/option-lists/roles", { name: "Shared role" })).json().data;
  const application = await create("applications", { organization: acme.id, role: temp.id });
  await link({ contactId: dana.id, organizationId: acme.id, roleId: temp.id });
  const kept = ((await request("GET", "/api/option-lists/roles")).json() as Option[]).filter((option) => option.id !== temp.id);

  expect((await request("GET", `/api/option-lists/roles/${temp.id}/usages`)).json()).toEqual({ records: 1, links: 1, clearable: true });
  const refused = await request("PUT", "/api/option-lists/roles", { options: kept, deleted: [temp.id], replacements: {} });
  expect(refused.json().message).toBe(copy.server.optionLists.inUseError(copy.terms.role, "Shared role", { records: 1, links: 1 }));

  const cleared = await request("PUT", "/api/option-lists/roles", { options: kept, deleted: [temp.id], replacements: {}, cleared: [temp.id] });
  expect(cleared.statusCode, cleared.body).toBe(200);
  expect((await request("GET", `/api/entities/applications/${application.id}`)).json().values.role).toBeNull();
  expect((await linksOf("contact", dana.id))[0]?.role).toBeNull();
});

test("deleting a link removes it; undo brings it back", async () => {
  const { dana, acme } = await pair();
  const { data } = await link({ contactId: dana.id, organizationId: acme.id });

  const response = await request("DELETE", `${url}/${data.id}`);
  expect(response.statusCode).toBe(200);
  expect(response.json().change.label).toBe(copy.changes.unlinked("Dana", "Acme"));
  expect(await linksOf("contact", dana.id)).toEqual([]);

  await undoLatest();
  expect((await linksOf("contact", dana.id)).map((row) => row.id)).toEqual([data.id]);
});

test("a link counts as a reference, and deleting either side takes its links in the same change", async () => {
  const { dana, acme } = await pair();
  const references = async (slug: string, id: string) => (await request("GET", `/api/entities/${slug}/${id}/references`)).json().removedFrom;
  expect(await references("contacts", dana.id)).toBe(0);
  const { data } = await link({ contactId: dana.id, organizationId: acme.id });
  expect(await references("contacts", dana.id)).toBe(1);
  expect(await references("organizations", acme.id)).toBe(1);

  const deleted = await request("DELETE", `/api/entities/organizations/${acme.id}`);
  expect(deleted.statusCode).toBe(200);
  expect(await linksOf("contact", dana.id)).toEqual([]);

  await undo(deleted.json().change.id);
  expect((await linksOf("contact", dana.id)).map((row) => row.id)).toEqual([data.id]);

  await request("DELETE", `/api/entities/contacts/${dana.id}`);
  expect(await linksOf("organization", acme.id)).toEqual([]);
  await undoLatest();
  expect((await linksOf("organization", acme.id)).map((row) => row.id)).toEqual([data.id]);
});

test("a list needs exactly one existing side", async () => {
  const { dana, acme } = await pair();
  const missing = "33333333-3333-4333-8333-333333333333";

  expect((await request("GET", url)).statusCode).toBe(400);
  expect((await request("GET", `${url}?contact=${dana.id}&organization=${acme.id}`)).statusCode).toBe(400);
  expect((await request("GET", `${url}?contact=${dana.id}&contact=${dana.id}`)).statusCode).toBe(400);
  const gone = await request("GET", `${url}?contact=${missing}`);
  expect(gone.statusCode).toBe(404);
  expect(gone.json()).toEqual({ message: copy.server.records.noRecordError(copy.terms.contact) });
  expect((await request("GET", `${url}?organization=nope`)).statusCode).toBe(404);
});

test("a create is refused when its input is bad or a side is gone", async () => {
  const { dana, acme } = await pair();
  const missing = "33333333-3333-4333-8333-333333333333";

  const bad = await request("POST", url, { contactId: dana.id });
  expect(bad.statusCode).toBe(400);
  expect(bad.json()).toEqual({ message: copy.common.requiredError(copy.terms.organization.title.one) });

  const gone = await request("POST", url, { contactId: dana.id, organizationId: missing });
  expect(gone.statusCode).toBe(409);
  expect(gone.json()).toEqual({ message: copy.server.links.recordGoneError });
  expect((await request("POST", url, { contactId: dana.id, organizationId: acme.id, roleId: missing })).statusCode).toBe(409);
  expect((await request("POST", url, { contactId: missing, newOrganization: { name: "Initech" } })).statusCode).toBe(409);
  const orgs: EntityRecord[] = (await request("GET", "/api/entities/organizations")).json();
  expect(orgs.map((org) => org.id)).toEqual([acme.id]);
});

test("editing or deleting a link that is gone is a 404", async () => {
  const { dana, acme } = await pair();
  const { data } = await link({ contactId: dana.id, organizationId: acme.id });
  await request("DELETE", `${url}/${data.id}`);

  for (const response of [await request("PATCH", `${url}/${data.id}`, { roleId: null }), await request("DELETE", `${url}/${data.id}`)]) {
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ message: copy.server.links.noLinkError });
  }
  expect((await request("DELETE", `${url}/nope`)).statusCode).toBe(404);
});

test("a link patch that changes nothing writes no change", async () => {
  const { dana, acme } = await pair();
  const [engineer] = roles as [Option];
  const { data } = await link({ contactId: dana.id, organizationId: acme.id, roleId: engineer.id });

  for (const patch of [{}, { roleId: engineer.id }]) {
    const response = await request("PATCH", `${url}/${data.id}`, patch);
    expect(response.statusCode, response.body).toBe(200);
    expect(response.json().change).toBeNull();
  }
});

test("a link naming a deleted Role is refused as a deleted option, like a record write", async () => {
  const { dana, acme } = await pair();
  const missing = "33333333-3333-4333-8333-333333333333";
  const { data } = await link({ contactId: dana.id, organizationId: acme.id });
  const recordWrite = await request("PATCH", `/api/entities/organizations/${acme.id}`, { kind: missing });
  expect(recordWrite.statusCode).toBe(409);

  for (const response of [
    await request("POST", url, { contactId: dana.id, newOrganization: { name: "Initech" }, roleId: missing }),
    await request("PATCH", `${url}/${data.id}`, { roleId: missing }),
  ]) {
    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual(recordWrite.json());
  }
});

// A Role save holds every Role, then moves links off the one it deletes; a link edit must not hold its row first.
test("a Role edit racing a Role save that moves links waits for it instead of deadlocking", async () => {
  const { dana, acme } = await pair();
  const [engineer, manager] = roles as [Option, Option];
  const { data } = await link({ contactId: dana.id, organizationId: acme.id, roleId: engineer.id });

  const response = await whileHeld(
    testApp.database.db,
    async (tx) => {
      await tx.execute(sql`SET LOCAL deadlock_timeout = '10s'`);
      await tx.execute(sql`SELECT id FROM roles FOR UPDATE`);
    },
    () => request("PATCH", `${url}/${data.id}`, { roleId: manager.id }),
    (tx) => tx.execute(sql`UPDATE contact_organization_links SET role_id = ${manager.id} WHERE role_id = ${engineer.id}`),
  );

  expect(response.statusCode, response.body).toBe(200);
});
