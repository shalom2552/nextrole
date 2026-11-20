import { copy, type EntityRecord, type LinkRowOf, type LinkWithSidesOf, type Option } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { applications, contacts, organizations } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { createTestApp, optionNamed, type TestApp } from "../test-app.js";

let testApp: TestApp;
let roles: Option[];

beforeAll(async () => {
  testApp = await createTestApp();
  roles = (await request("GET", "/api/option-lists/hiring-roles")).json();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(applications);
    await tx.delete(contacts);
    await tx.delete(organizations);
  });
});

const url = "/api/links/contact-applications";

function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", path: string, payload?: object) {
  return testApp.app.inject({ method, url: path, payload });
}

async function create(slug: string, values: object): Promise<EntityRecord> {
  const response = await request("POST", `/api/entities/${slug}`, values);
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function link(body: object): Promise<{ data: LinkWithSidesOf<"contact" | "application">; change: { id: string } }> {
  const response = await request("POST", url, body);
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

async function linksOf(side: "contact" | "application", id: string) {
  const response = await request("GET", `${url}?${side}=${id}`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json() as LinkRowOf[];
}

const undoLatest = async () => expect((await request("POST", "/api/changes/undo-latest")).statusCode).toBe(200);

async function pair() {
  const dana = await create("contacts", { name: "Dana" });
  const acme = await create("organizations", { name: "Acme" });
  const application = await create("applications", { organization: acme.id, role: await optionNamed(testApp, "roles", "Engineer") });
  return { dana, acme, application };
}

test("Hiring roles are seeded", () => {
  expect(roles.map((role) => role.name)).toEqual(["Recruiter", "Hiring Manager", "Interviewer"]);
});

test("add, change the role, and remove a person on an Application", async () => {
  const { dana, application } = await pair();
  const [recruiter, manager] = roles as [Option, Option];
  const { data } = await link({ contactId: dana.id, applicationId: application.id, roleId: recruiter.id });

  expect((await linksOf("application", application.id)).map((row) => [row.other.title, row.role?.name])).toEqual([["Dana", "Recruiter"]]);
  expect((await linksOf("contact", dana.id)).map((row) => row.other.id)).toEqual([application.id]);

  const changed = await request("PATCH", `${url}/${data.id}`, { roleId: manager.id });
  expect(changed.statusCode, changed.body).toBe(200);
  expect((await linksOf("application", application.id))[0]?.role?.name).toBe("Hiring Manager");

  expect((await request("DELETE", `${url}/${data.id}`)).statusCode).toBe(200);
  expect(await linksOf("application", application.id)).toEqual([]);
  await undoLatest();
  expect((await linksOf("application", application.id)).map((row) => row.id)).toEqual([data.id]);
});

test("a person may have no role", async () => {
  const { dana, application } = await pair();
  await link({ contactId: dana.id, applicationId: application.id });
  expect((await linksOf("contact", dana.id))[0]?.role).toBeNull();
});

test("an Application cannot be created inline", async () => {
  const { dana } = await pair();
  const response = await request("POST", url, { contactId: dana.id, newApplication: { role: "X" } });
  expect(response.statusCode).toBe(400);
});

test("deleting the Contact or the Application removes the link, and undo restores it", async () => {
  const { dana, application } = await pair();
  const { data } = await link({ contactId: dana.id, applicationId: application.id });

  const deletedApplication = await request("DELETE", `/api/entities/applications/${application.id}`);
  expect(deletedApplication.statusCode).toBe(200);
  expect(await linksOf("contact", dana.id)).toEqual([]);
  await undoLatest();
  expect((await linksOf("contact", dana.id)).map((row) => row.id)).toEqual([data.id]);

  expect((await request("DELETE", `/api/entities/contacts/${dana.id}`)).statusCode).toBe(200);
  expect(await linksOf("application", application.id)).toEqual([]);
  await undoLatest();
  expect((await linksOf("application", application.id)).map((row) => row.id)).toEqual([data.id]);
});

test("deleting an Organization takes its Applications' links, and undo restores them", async () => {
  const { dana, acme, application } = await pair();
  const { data } = await link({ contactId: dana.id, applicationId: application.id });
  expect((await request("DELETE", `/api/entities/organizations/${acme.id}`)).statusCode).toBe(200);
  expect(await linksOf("contact", dana.id)).toEqual([]);
  await undoLatest();
  expect((await linksOf("contact", dana.id)).map((row) => row.id)).toEqual([data.id]);
});

test("a Hiring role in use counts as a usage, and deleting it moves its links to the replacement", async () => {
  const { dana, application } = await pair();
  const added = await request("POST", "/api/option-lists/hiring-roles", { name: "Temp role" });
  expect(added.statusCode, added.body).toBe(200);
  const temp: Option = added.json().data;
  const keep = roles[0] as Option;
  await link({ contactId: dana.id, applicationId: application.id, roleId: temp.id });

  expect((await request("GET", `/api/option-lists/hiring-roles/${temp.id}/usages`)).json()).toEqual({ records: 0, links: 1, clearable: true });
  const all: Option[] = (await request("GET", "/api/option-lists/hiring-roles")).json();
  const kept = all.filter((option) => option.id !== temp.id);

  const refused = await request("PUT", "/api/option-lists/hiring-roles", { options: kept, deleted: [temp.id], replacements: {} });
  expect(refused.statusCode).toBe(409);
  expect(refused.json().message).toBe(copy.server.optionLists.inUseError(copy.terms.hiringRole, "Temp role", { records: 0, links: 1 }));

  const saved = await request("PUT", "/api/option-lists/hiring-roles", { options: kept, deleted: [temp.id], replacements: { [temp.id]: keep.id } });
  expect(saved.statusCode, saved.body).toBe(200);
  expect((await linksOf("contact", dana.id))[0]?.role?.name).toBe(keep.name);
});

test("a Hiring role in use can be cleared instead: the person stays on the Application with no role, and undo restores it", async () => {
  const { dana, application } = await pair();
  const added = await request("POST", "/api/option-lists/hiring-roles", { name: "Cleared role" });
  const temp: Option = added.json().data;
  await link({ contactId: dana.id, applicationId: application.id, roleId: temp.id });
  const kept = ((await request("GET", "/api/option-lists/hiring-roles")).json() as Option[]).filter((option) => option.id !== temp.id);

  const saved = await request("PUT", "/api/option-lists/hiring-roles", { options: kept, deleted: [temp.id], replacements: {}, cleared: [temp.id] });
  expect(saved.statusCode, saved.body).toBe(200);
  expect((await linksOf("contact", dana.id)).map((row) => row.role)).toEqual([null]);

  expect((await request("POST", `/api/changes/${saved.json().change.id}/undo`)).statusCode).toBe(200);
  expect((await linksOf("contact", dana.id))[0]?.role?.id).toBe(temp.id);
});

test("link toasts name an Application by its role and Organization, since an Organization can have several", async () => {
  const { dana, application } = await pair();
  const made = await link({ contactId: dana.id, applicationId: application.id });
  expect((await request("PATCH", `${url}/${made.data.id}`, { roleId: roles[0]?.id })).json().change.label).toBe(copy.changes.linkChanged(copy.terms.hiringRole, "Dana", "Acme · Engineer"));

  const removed = await request("DELETE", `${url}/${made.data.id}`);
  expect(removed.json().change.label).toBe(copy.changes.unlinked("Dana", "Acme · Engineer"));
});

test("an Application with no role is named by its Organization alone", async () => {
  const dana = await create("contacts", { name: "Dana" });
  const acme = await create("organizations", { name: "Acme" });
  const bare = await create("applications", { organization: acme.id });
  const made = await link({ contactId: dana.id, applicationId: bare.id });

  const label: string = (await request("DELETE", `${url}/${made.data.id}`)).json().change.label;
  expect(label).toBe(copy.changes.unlinked("Dana", "Acme"));
  expect(label).not.toContain(",");
});

test("a Contact's Application rows carry the Application's full name and its values, so a row shows its Stage without the list", async () => {
  const { dana, application } = await pair();
  await link({ contactId: dana.id, applicationId: application.id });
  const [row] = await linksOf("contact", dana.id);
  expect(row?.other).toMatchObject({ title: "Acme", subtitle: "Engineer", oneLine: "Acme · Engineer" });
  expect(row?.other.values.stage).toBe(application.values.stage);
});
