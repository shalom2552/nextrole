import { expect, test } from "vitest";
import { defineSettings, optionListColorSettings, parseSettingsPatch } from "./settings.js";

const definitions = defineSettings({
  quietDays: { kind: "integer", label: "Quiet after", unit: { one: "day", other: "days" }, min: 1, max: 90, default: 14 },
  weekStartsMonday: { kind: "boolean", label: "Week starts on Monday", default: true },
  snapStep: {
    kind: "select",
    label: "Calendar snap step",
    options: [
      { value: "15", label: "15 minutes" },
      { value: "30", label: "30 minutes" },
    ],
    default: "15",
  },
  tint: {
    kind: "swatch",
    label: "Tint",
    swatches: [
      { value: "white", label: "White", color: { dark: "white" } },
      { value: "blue", label: "Blue", color: { dark: "blue", light: "navy" } },
    ],
    default: "white",
  },
});

test("a patch of known settings with valid values is accepted", () => {
  expect(parseSettingsPatch(definitions, { quietDays: 90, weekStartsMonday: false, snapStep: "30" })).toEqual({
    ok: true,
    value: { quietDays: 90, weekStartsMonday: false, snapStep: "30" },
  });
});

test("an empty patch is accepted", () => {
  expect(parseSettingsPatch(definitions, {})).toEqual({ ok: true, value: {} });
});

test("each invalid value is reported against its setting, by label", () => {
  expect(parseSettingsPatch(definitions, { quietDays: 0, snapStep: "45" })).toEqual({
    ok: false,
    message: "Quiet after must be a whole number from 1 to 90. Calendar snap step must be one of its choices.",
    errors: {
      quietDays: "Quiet after must be a whole number from 1 to 90.",
      snapStep: "Calendar snap step must be one of its choices.",
    },
  });
});

test("an integer setting rejects fractions and non-numbers", () => {
  for (const value of [1.5, "14", null, Number.NaN]) {
    expect(parseSettingsPatch(definitions, { quietDays: value })).toMatchObject({ ok: false });
  }
});

test("a boolean setting accepts only true or false", () => {
  for (const value of ["true", 1, null]) {
    expect(parseSettingsPatch(definitions, { weekStartsMonday: value })).toMatchObject({
      ok: false,
      errors: { weekStartsMonday: "Week starts on Monday must be on or off." },
    });
  }
});

test("an unknown setting is rejected", () => {
  expect(parseSettingsPatch(definitions, { theme: "dark" })).toEqual({
    ok: false,
    message: "Unknown setting: theme.",
    errors: { theme: "Unknown setting: theme." },
  });
});

test("a patch that is not an object is rejected", () => {
  for (const input of [null, [], "quietDays", 3]) {
    expect(parseSettingsPatch(definitions, input)).toEqual({
      ok: false,
      message: "Settings must be an object.",
      errors: {},
    });
  }
});

test("a setting with an invalid default is rejected when defined", () => {
  expect(() =>
    defineSettings({ snapStep: { kind: "select", label: "Snap", options: [{ value: "15", label: "15" }], default: "45" } }),
  ).toThrow("setting snapStep has an invalid default: Snap must be one of its choices.");
});

test("each Palette-colored list has a color setting, off by default; the Palette has none", () => {
  expect(optionListColorSettings).toEqual({
    organizationKindsColor: { kind: "boolean", label: "Organization kinds color", default: false },
    companySizesColor: { kind: "boolean", label: "Company sizes color", default: false },
    industriesColor: { kind: "boolean", label: "Industries color", default: false },
    locationsColor: { kind: "boolean", label: "Locations color", default: false },
    contactKindsColor: { kind: "boolean", label: "Contact kinds color", default: false },
    contactMethodKindsColor: { kind: "boolean", label: "Contact methods color", default: false },
    rolesColor: { kind: "boolean", label: "Roles color", default: false },
  });
});

test("a swatch setting accepts only the key of one of its swatches", () => {
  expect(parseSettingsPatch(definitions, { tint: "blue" })).toEqual({ ok: true, value: { tint: "blue" } });
  for (const value of ["green", "blue ", null, 1]) {
    expect(parseSettingsPatch(definitions, { tint: value })).toMatchObject({
      ok: false,
      errors: { tint: "Tint must be one of its colors." },
    });
  }
});

test("a swatch setting with a default outside its swatches is rejected when defined", () => {
  expect(() =>
    defineSettings({
      tint: { kind: "swatch", label: "Tint", swatches: [{ value: "white", label: "White", color: { dark: "white" } }], default: "red" },
    }),
  ).toThrow("setting tint has an invalid default: Tint must be one of its colors.");
});
