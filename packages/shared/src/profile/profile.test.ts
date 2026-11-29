import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { maxSalaryAmount } from "../fields/salary.js";
import { currencyCodes } from "./currency.js";
import { emptyProfile, parseProfilePatch, profileFields } from "./profile.js";

const labels = copy.app.settings.profile;

const roleId = "0190a1b2-0000-7000-8000-000000000001";
const placeId = "0190a1b2-0000-7000-8000-000000000002";

test("a filled patch keeps every value as typed, trimmed", () => {
  const patch = {
    fullName: "  Sam Okafor ",
    headline: "Senior Backend Engineer",
    location: placeId,
    email: "sam@example.com",
    phone: "+49 151 2345 6789",
    pitch: "Backend engineer, seven years in Go.",
    linkedin: "linkedin.com/in/sam",
    github: "https://github.com/sam",
    website: "sam.dev",
    targetRoles: [roleId],
    targetLocations: [placeId],
    salaryMinimum: 85000,
    salaryTarget: 105000,
    currency: "EUR",
    noticePeriod: "One month",
    availableFrom: "2027-01-15",
    workAuthorization: "Work permit",
  };

  expect(parseProfilePatch(patch)).toEqual({
    ok: true,
    value: { ...patch, fullName: "Sam Okafor", linkedin: "https://linkedin.com/in/sam", website: "https://sam.dev" },
  });
});

test("the empty Profile names every field and the currency, all empty", () => {
  expect(Object.keys(emptyProfile).toSorted()).toEqual([...profileFields.map((field) => field.key), "currency"].toSorted());
  expect(emptyProfile.targetRoles).toEqual([]);
  expect(emptyProfile.fullName).toBeNull();
  expect(emptyProfile.currency).toBeNull();
});

test("a patch names only what it changes, and blank text clears", () => {
  expect(parseProfilePatch({ headline: "  " })).toEqual({ ok: true, value: { headline: null } });
  expect(parseProfilePatch({})).toEqual({ ok: true, value: {} });
});

test.each([
  ["email", "not an email", copy.fields.value.email(labels.email)],
  ["phone", "call me", copy.fields.value.phone(labels.phone)],
  ["website", "ftp://example.com", copy.fields.value.url(labels.website)],
  ["salaryMinimum", -1, copy.fields.value.between(labels.salaryMinimum, 0, maxSalaryAmount)],
  ["salaryTarget", "lots", copy.fields.value.mustBeNumber(labels.salaryTarget)],
  ["salaryTarget", 105000.5, copy.fields.value.wholeNumber(labels.salaryTarget)],
  ["availableFrom", "2027-02-30", copy.fields.value.date(labels.availableFrom)],
  ["targetRoles", [roleId, roleId], copy.fields.value.optionTwice(labels.targetRoles)],
  ["location", "Berlin", copy.fields.value.oneOption(labels.location)],
  ["currency", "euro", labels.currencyError],
])("a bad %s is refused at its key", (key, value, message) => {
  expect(parseProfilePatch({ [key]: value })).toEqual({ ok: false, message, errors: { [key]: message } });
});

test("an unknown key is refused at that key", () => {
  const message = labels.unknown("photo");
  expect(parseProfilePatch({ photo: "me.png" })).toEqual({ ok: false, message, errors: { photo: message } });
});

test("a patch that is not a set of named values is refused", () => {
  for (const input of [null, "Sam", ["Sam"]]) expect(parseProfilePatch(input)).toEqual({ ok: false, message: labels.mustBeObject, errors: {} });
});

test("currency is a standard code, and clearing it is allowed", () => {
  expect(currencyCodes).toContain("EUR");
  expect(currencyCodes).toContain("ILS");
  expect(parseProfilePatch({ currency: "usd" })).toEqual({ ok: true, value: { currency: "USD" } });
  expect(parseProfilePatch({ currency: null })).toEqual({ ok: true, value: { currency: null } });
  expect(parseProfilePatch({ currency: "XYZ" })).toMatchObject({ ok: false, errors: { currency: labels.currencyError } });
});

test("the currency codes are the app's own fixed list, not the runtime's, so a withdrawn code is refused on every device", () => {
  expect(parseProfilePatch({ currency: "VED" })).toEqual({ ok: true, value: { currency: "VED" } });
  for (const withdrawn of ["HRK", "ZWL", "XDR"]) expect(parseProfilePatch({ currency: withdrawn })).toMatchObject({ ok: false });
  expect(new Set(currencyCodes).size).toBe(currencyCodes.length);
  expect(currencyCodes.every((code) => /^[A-Z]{3}$/.test(code))).toBe(true);
});
