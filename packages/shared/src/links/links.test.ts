import { expect, test } from "vitest";
import { applicationType } from "../entities/applications.js";
import { contactType } from "../entities/contacts.js";
import { locationsList } from "../option-lists/registry.js";
import { contactApplicationsLink } from "./contact-applications.js";
import { contactOrganizationsLink } from "./contact-organizations.js";
import { defineLink, linkRowOnSide, linkSideNames, otherLinkSide, parseLinkEdit, parseNewLink } from "./links.js";
import { linkUsersOfLists, links, optionUsers } from "./registry.js";

const fixture = defineLink({ slug: "person-openings", sides: { person: contactType, opening: applicationType }, roleList: locationsList });

const personId = "11111111-1111-4111-8111-111111111111";
const openingId = "22222222-2222-4222-8222-222222222222";
const roleId = "33333333-3333-4333-8333-333333333333";

test("a link's sides keep their declared order, and each names the other", () => {
  expect(linkSideNames(fixture)).toEqual(["person", "opening"]);
  expect(otherLinkSide(fixture, "person")).toBe("opening");
  expect(otherLinkSide(fixture, "opening")).toBe("person");
});

test("a create reads each side by its own keys and the role from the link's list", () => {
  expect(parseNewLink(fixture, { personId, openingId, roleId })).toEqual({
    ok: true,
    value: { person: { id: personId }, opening: { id: openingId }, roleId },
  });
  expect(parseNewLink(fixture, { newPerson: { name: " Ada " }, openingId })).toEqual({
    ok: true,
    value: { person: { name: "Ada" }, opening: { id: openingId }, roleId: null },
  });
  expect(parseNewLink(fixture, { personId })).toEqual({ ok: false, message: expect.stringMatching(/^Application\b/) });
  expect(parseNewLink(fixture, { personId, openingId, roleId: "Remote" })).toEqual({ ok: false, message: expect.stringMatching(/^Location\b/) });
  expect(parseLinkEdit(fixture, { roleId: 3 })).toEqual({ ok: false, message: expect.stringMatching(/^Location\b/) });
  expect(parseLinkEdit(fixture, { roleId })).toEqual({ ok: true, value: { roleId } });
});

test("a side whose title is not typed text cannot be created by name", () => {
  expect(parseNewLink(fixture, { personId, newOpening: { name: "Acme" } })).toEqual({ ok: false, message: expect.stringMatching(/^Application\b.*existing/) });
});

test("a row on one side carries the other side's record", () => {
  const person = { id: personId, title: "Ada", oneLine: "Ada", subtitle: null, values: {} };
  const opening = { id: openingId, title: "Acme", oneLine: "Acme · Engineer", subtitle: "Engineer", values: {} };
  const link = { id: roleId, personId, openingId, role: null, person, opening };

  expect(linkRowOnSide(fixture, "person", link)).toEqual({ id: roleId, personId, openingId, role: null, other: opening });
  expect(linkRowOnSide(fixture, "opening", link)).toEqual({ id: roleId, personId, openingId, role: null, other: person });
});

test("Contacts on Applications pick their role from Hiring roles, a list Applications own", () => {
  expect(linkSideNames(contactApplicationsLink)).toEqual(["contact", "application"]);
  expect(contactApplicationsLink.roleList).toMatchObject({ slug: "hiring-roles", title: "Hiring roles", owner: "applications" });
});

test("each registered link's role list names its use for the list's Used by", () => {
  expect(links).toContain(contactOrganizationsLink);
  expect(new Set(links.map((link) => link.slug)).size).toBe(links.length);
  expect(linkUsersOfLists(links)).toContainEqual({ list: "roles", group: "Contacts", label: "Organization role" });
  expect(linkUsersOfLists([fixture])).toEqual([{ list: "locations", group: "Contacts", label: "Application role" }]);
});

test("an option of a link's role list is used by links, any other by records", () => {
  expect(optionUsers("hiring-roles")).toEqual({ singular: "link", plural: "links" });
  expect(optionUsers("roles")).toEqual({ singular: "link", plural: "links" });
  expect(optionUsers("stages")).toEqual({ singular: "record", plural: "records" });
});
