import { expect, test } from "vitest";
import { parseLinkCreate, parseLinkPatch, sortLinks } from "./contact-organizations.js";

const contactId = "11111111-1111-4111-8111-111111111111";
const organizationId = "22222222-2222-4222-8222-222222222222";

const roleId = "33333333-3333-4333-8333-333333333333";

test("a create needs a Contact and an Organization by id and reads the role", () => {
  expect(parseLinkCreate({ contactId, organizationId, roleId })).toEqual({
    ok: true,
    value: { contact: { id: contactId }, organization: { id: organizationId }, roleId },
  });
  expect(parseLinkCreate({ contactId, organizationId })).toMatchObject({ ok: true, value: { roleId: null } });
  expect(parseLinkCreate({ contactId, organizationId, roleId: "" })).toMatchObject({ ok: true, value: { roleId: null } });
});

test("either side can be a new record by name instead of an id", () => {
  expect(parseLinkCreate({ contactId, newOrganization: { name: " Acme " } })).toMatchObject({
    ok: true,
    value: { contact: { id: contactId }, organization: { name: "Acme" } },
  });
  expect(parseLinkCreate({ newContact: { name: "Ada" }, organizationId })).toMatchObject({
    ok: true,
    value: { contact: { name: "Ada" }, organization: { id: organizationId } },
  });
});

test("a create without a valid side, or with both an id and a new record, is refused", () => {
  expect(parseLinkCreate({ contactId })).toEqual({ ok: false, message: "Organization is required." });
  expect(parseLinkCreate({ contactId: "nope", organizationId })).toEqual({ ok: false, message: "Contact is required." });
  expect(parseLinkCreate({ contactId, newOrganization: { name: " " } })).toEqual({ ok: false, message: "Name is required." });
  expect(parseLinkCreate({ contactId, organizationId, newOrganization: { name: "Acme" } })).toEqual({
    ok: false,
    message: "Organization must be an existing or a new record, not both.",
  });
  expect(parseLinkCreate("x")).toEqual({ ok: false, message: "A link must be an object." });
});

test("a role must be one of the Roles options", () => {
  expect(parseLinkCreate({ contactId, organizationId, roleId: "Engineer" })).toEqual({ ok: false, message: "Role must be one of its options." });
  expect(parseLinkPatch({ roleId: 3 })).toEqual({ ok: false, message: "Role must be one of its options." });
});

test("a patch reads the role only when it has one; blank clears", () => {
  expect(parseLinkPatch({})).toEqual({ ok: true, value: {} });
  expect(parseLinkPatch({ roleId: null })).toEqual({ ok: true, value: { roleId: null } });
  expect(parseLinkPatch({ roleId: "" })).toEqual({ ok: true, value: { roleId: null } });
  expect(parseLinkPatch({ roleId })).toEqual({ ok: true, value: { roleId } });
  expect(parseLinkPatch(null)).toEqual({ ok: false, message: "A link must be an object." });
});

test("sortLinks orders by the other side's title, ignoring case", () => {
  const links = [{ other: { title: "globex" } }, { other: { title: "Acme" } }, { other: { title: "Initech" } }];
  expect(sortLinks(links).map((link) => link.other.title)).toEqual(["Acme", "globex", "Initech"]);
  expect(links[0]?.other.title).toBe("globex");
});
