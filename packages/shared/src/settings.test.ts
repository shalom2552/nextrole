import { expect, test } from "vitest";
import { defineSettings, parseSettingsPatch } from "./settings.js";

const definitions = defineSettings({
  quietDays: { kind: "integer", label: "Quiet after", unit: "days", min: 1, max: 90, default: 14 },
  snapMinutes: { kind: "integer", label: "Calendar snap", unit: "minutes", min: 5, max: 60, default: 15 },
});

test("a patch of known settings within bounds is accepted", () => {
  expect(parseSettingsPatch(definitions, { quietDays: 90, snapMinutes: 5 })).toEqual({
    ok: true,
    value: { quietDays: 90, snapMinutes: 5 },
  });
});

test("an empty patch is accepted", () => {
  expect(parseSettingsPatch(definitions, {})).toEqual({ ok: true, value: {} });
});

test("a value outside its bounds is rejected with the setting's label", () => {
  expect(parseSettingsPatch(definitions, { quietDays: 0 })).toEqual({
    ok: false,
    message: "Quiet after must be a whole number from 1 to 90.",
  });
  expect(parseSettingsPatch(definitions, { snapMinutes: 61 })).toMatchObject({ ok: false });
});

test("an integer setting rejects fractions and non-numbers", () => {
  for (const value of [1.5, "14", null, Number.NaN]) {
    expect(parseSettingsPatch(definitions, { quietDays: value })).toMatchObject({ ok: false });
  }
});

test("an unknown setting is rejected", () => {
  expect(parseSettingsPatch(definitions, { theme: "dark" })).toEqual({
    ok: false,
    message: "Unknown setting: theme.",
  });
});

test("a patch that is not an object is rejected", () => {
  for (const input of [null, [], "quietDays", 3]) {
    expect(parseSettingsPatch(definitions, input)).toEqual({ ok: false, message: "Settings must be an object." });
  }
});
