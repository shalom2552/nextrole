import { applicationType, contactType, copy, listTitleTaken, organizationType, parseBulkIds, viewGone } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { customFieldDefinitions, organizations, userLists } from "./db/schema.js";
import { noSuchRecord } from "./entities/store.js";
import { withoutJournal } from "./journal/journal.js";
import { createTestApp, type TestApp } from "./test-app.js";

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(organizations);
    await tx.delete(customFieldDefinitions);
    await tx.delete(userLists);
  });
});

const missing = "00000000-0000-4000-8000-000000000000";

function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object, headers?: Record<string, string>) {
  return testApp.app.inject({ method, url, payload, headers });
}

async function answer(response: ReturnType<typeof request>) {
  const { statusCode, body } = await response;
  return { status: statusCode, body: JSON.parse(body) };
}

const refused = (status: number, message: string, errors?: object) => ({ status, body: { message, ...(errors && { errors }) } });

test("a refusal without a record answers its status and message, and field errors only where it has them", async () => {
  const { server } = copy;
  const pickType = server.pickRecordTypeError;
  const expectations: [ReturnType<typeof request>, ReturnType<typeof refused>][] = [
    [request("GET", "/api/mentions?to=nope"), refused(400, server.mentions.toError)],
    [request("GET", "/api/views"), refused(400, pickType)],
    [request("GET", "/api/views?entityType=nope"), refused(400, server.unknownRecordTypeError("nope"))],
    [request("PATCH", `/api/views/${missing}`, {}), refused(404, viewGone)],
    [request("GET", "/api/custom-fields?entityType=nope"), refused(400, server.unknownRecordTypeError("nope"))],
    [request("GET", "/api/custom-fields/filled"), refused(400, pickType)],
    [request("POST", "/api/custom-fields", {}), refused(400, pickType, { entityType: pickType })],
    [request("PUT", "/api/custom-fields/order", {}), refused(400, pickType)],
    [request("PUT", "/api/custom-fields/order", { entityType: "contacts", ids: ["nope"] }), refused(400, server.fields.orderError)],
    [request("PATCH", `/api/custom-fields/${missing}`, {}), refused(404, server.fields.notFoundError)],
    [request("GET", "/api/entities/nope"), refused(404, server.records.noTypeError("nope"))],
    [request("GET", `/api/entities/contacts/${missing}`), refused(404, noSuchRecord(contactType))],
    [request("PATCH", `/api/entities/nope/${missing}`, {}), refused(404, server.records.noTypeError("nope"))],
    [request("POST", "/api/entities/contacts/delete", {}), refused(400, (parseBulkIds({}) as { message: string }).message)],
    [request("GET", `/api/entities/contacts/${missing}/interactions`), refused(404, noSuchRecord(contactType))],
    [request("GET", `/api/entities/applications/${missing}/stage-history`), refused(404, noSuchRecord(applicationType))],
    [request("PATCH", `/api/entities/applications/${missing}/stage-history/nope`, {}), refused(404, noSuchRecord(applicationType))],
    [request("PATCH", "/api/option-lists/stages", { title: "Steps" }), refused(409, server.optionLists.builtInError("renamed"))],
    [request("DELETE", "/api/option-lists/stages", {}), refused(409, server.optionLists.builtInError("deleted"))],
    [request("GET", `/api/option-lists/${missing}`), refused(404, server.optionLists.noListError(missing))],
    [request("GET", "/api/option-lists/stages/nope/usages"), refused(404, server.optionLists.noOptionError)],
    [request("GET", "/api/links/contact-applications"), refused(400, server.links.oneSideError(["contact", "application"]))],
    [request("GET", `/api/links/contact-applications?contact=${missing}`), refused(404, noSuchRecord(contactType))],
    [request("PATCH", `/api/links/contact-applications/${missing}`, {}), refused(404, server.links.noLinkError)],
    [request("POST", `/api/changes/${missing}/undo`, {}), { status: 404, body: { message: expect.any(String) } }],
    [request("POST", "/api/changes/undo-latest", {}, { "sec-fetch-site": "cross-site" }), refused(403, server.crossSiteError)],
  ];

  for (const [response, expected] of expectations) expect(await answer(response)).toEqual(expected);
});

test("a record type with no duplicate, and a field patch with a bad time zone or lost list, each answer their own refusal", async () => {
  const acme = (await request("POST", "/api/entities/organizations", { name: "Acme" })).json().data;
  const field = (await request("POST", "/api/custom-fields", { entityType: "organizations", label: "Mode", kind: "text" })).json().data;
  const { fields } = copy.server;

  expect(await answer(request("POST", `/api/entities/organizations/${acme.id}/duplicate`, {}))).toEqual(refused(404, copy.server.records.noDuplicateError(organizationType.labels)));
  const zone = fields.timeZoneError("Nowhere");
  expect(await answer(request("PATCH", `/api/custom-fields/${field.id}`, { timeZone: "Nowhere" }))).toEqual(refused(400, zone, { timeZone: zone }));
  expect(await answer(request("POST", `/api/custom-fields/${field.id}/preview`, { lost: 3 }))).toEqual(refused(400, fields.lostError, { lost: fields.lostError }));
});

test("a list title already taken is refused at its title field", async () => {
  expect((await request("POST", "/api/option-lists", { title: "Modes" })).statusCode).toBe(200);

  expect(await answer(request("POST", "/api/option-lists", { title: "modes" }))).toEqual(refused(409, listTitleTaken, { title: listTitleTaken }));
});
