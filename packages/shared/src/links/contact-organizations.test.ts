import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { contactOrganizationsLink } from "./contact-organizations.js";
import { parseLinkEdit, parseNewLink, sortLinks } from "./links.js";

const contactId = "11111111-1111-4111-8111-111111111111";
const organizationId = "22222222-2222-4222-8222-222222222222";

const roleId = "33333333-3333-4333-8333-333333333333";

test("a create needs a Contact and an Organization by id and reads the role", () => {
  expect(parseNewLink(contactOrganizationsLink, { contactId, organizationId, roleId })).toEqual({
    ok: true,
    value: { contact: { id: contactId }, organization: { id: organizationId }, roleId },
  });
  expect(parseNewLink(contactOrganizationsLink, { contactId, organizationId })).toMatchObject({ ok: true, value: { roleId: null } });
  expect(parseNewLink(contactOrganizationsLink, { contactId, organizationId, roleId: "" })).toMatchObject({ ok: true, value: { roleId: null } });
});

test("either side can be a new record by name instead of an id", () => {
  expect(parseNewLink(contactOrganizationsLink, { contactId, newOrganization: { name: " Acme " } })).toMatchObject({
    ok: true,
    value: { contact: { id: contactId }, organization: { name: "Acme" } },
  });
  expect(parseNewLink(contactOrganizationsLink, { newContact: { name: "Ada" }, organizationId })).toMatchObject({
    ok: true,
    value: { contact: { name: "Ada" }, organization: { id: organizationId } },
  });
});

test("a create without a valid side, or with both an id and a new record, is refused", () => {
  expect(parseNewLink(contactOrganizationsLink, { contactId })).toEqual({ ok: false, message: copy.common.requiredError(copy.terms.organization.title.one) });
  expect(parseNewLink(contactOrganizationsLink, { contactId: "nope", organizationId })).toEqual({ ok: false, message: copy.common.requiredError(copy.terms.contact.title.one) });
  expect(parseNewLink(contactOrganizationsLink, { contactId, newOrganization: { name: " " } })).toEqual({ ok: false, message: copy.common.requiredError(copy.records.fields.name) });
  expect(parseNewLink(contactOrganizationsLink, { contactId, organizationId, newOrganization: { name: "Acme" } })).toEqual({
    ok: false,
    message: copy.records.links.sideBothError(copy.terms.organization.title.one),
  });
  expect(parseNewLink(contactOrganizationsLink, "x")).toEqual({ ok: false, message: copy.records.links.notObjectError });
});

test("a role must be one of the Roles options", () => {
  expect(parseNewLink(contactOrganizationsLink, { contactId, organizationId, roleId: "Engineer" })).toEqual({ ok: false, message: copy.records.links.roleOptionError(copy.terms.role) });
  expect(parseLinkEdit(contactOrganizationsLink, { roleId: 3 })).toEqual({ ok: false, message: copy.records.links.roleOptionError(copy.terms.role) });
});

test("a patch reads the role only when it has one; blank clears", () => {
  expect(parseLinkEdit(contactOrganizationsLink, {})).toEqual({ ok: true, value: {} });
  expect(parseLinkEdit(contactOrganizationsLink, { roleId: null })).toEqual({ ok: true, value: { roleId: null } });
  expect(parseLinkEdit(contactOrganizationsLink, { roleId: "" })).toEqual({ ok: true, value: { roleId: null } });
  expect(parseLinkEdit(contactOrganizationsLink, { roleId })).toEqual({ ok: true, value: { roleId } });
  expect(parseLinkEdit(contactOrganizationsLink, null)).toEqual({ ok: false, message: copy.records.links.notObjectError });
});

test("sortLinks orders by the other side's title, ignoring case", () => {
  const links = [{ other: { title: "globex" } }, { other: { title: "Acme" } }, { other: { title: "Initech" } }];
  expect(sortLinks(links).map((link) => link.other.title)).toEqual(["Acme", "globex", "Initech"]);
  expect(links[0]?.other.title).toBe("globex");
});
