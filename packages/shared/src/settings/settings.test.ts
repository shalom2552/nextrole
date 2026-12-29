import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { notificationKinds } from "../notifications/registry.js";
import { optionListColorKey, optionLists } from "../option-lists/registry.js";
import { calendarSettingKeys, defineSettings, optionListColorSettings, parseSettingsPatch, settingDefaults, settingDefinitions, settingsPairErrors } from "./settings.js";

const definitions = defineSettings({
  quietDays: { kind: "integer", label: "Quiet after", unit: { one: "day", many: "days" }, min: 1, max: 90, default: 14 },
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

test("a patch of known settings with valid values, or an empty one, is accepted", () => {
  expect(parseSettingsPatch(definitions, { quietDays: 90, weekStartsMonday: false, snapStep: "30" })).toEqual({
    ok: true,
    value: { quietDays: 90, weekStartsMonday: false, snapStep: "30" },
  });
  expect(parseSettingsPatch(definitions, {})).toEqual({ ok: true, value: {} });
});

test("each invalid value is reported against its setting", () => {
  const result = parseSettingsPatch(definitions, { quietDays: 0, snapStep: "45" });
  expect(result).toMatchObject({ ok: false, errors: { quietDays: expect.any(String), snapStep: expect.any(String) } });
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
      errors: { weekStartsMonday: copy.app.settings.mustBeOnOrOff("Week starts on Monday") },
    });
  }
});

test("an unknown setting is rejected", () => {
  expect(parseSettingsPatch(definitions, { fontSize: "large" })).toEqual({
    ok: false,
    message: copy.app.settings.unknown("fontSize"),
    errors: { fontSize: copy.app.settings.unknown("fontSize") },
  });
});

test("a patch that is not an object is rejected", () => {
  for (const input of [null, [], "quietDays", 3]) {
    expect(parseSettingsPatch(definitions, input)).toEqual({
      ok: false,
      message: copy.app.settings.mustBeObject,
      errors: {},
    });
  }
});

test("a setting with an invalid default is rejected when defined", () => {
  expect(() => defineSettings({ snapStep: { kind: "select", label: "Snap", options: [{ value: "15", label: "15" }], default: "45" } })).toThrow(
    `setting snapStep has an invalid default: ${copy.app.settings.mustBeOneOfChoices("Snap")}`,
  );
});

test("a swatch setting accepts only the key of one of its swatches", () => {
  expect(parseSettingsPatch(definitions, { tint: "blue" })).toEqual({ ok: true, value: { tint: "blue" } });
  for (const value of ["green", "blue ", null, 1]) {
    expect(parseSettingsPatch(definitions, { tint: value })).toMatchObject({
      ok: false,
      errors: { tint: copy.app.settings.mustBeOneOfColors("Tint") },
    });
  }
});

test("a swatch setting with a default outside its swatches is rejected when defined", () => {
  expect(() =>
    defineSettings({
      tint: { kind: "swatch", label: "Tint", swatches: [{ value: "white", label: "White", color: { dark: "white" } }], default: "red" },
    }),
  ).toThrow(`setting tint has an invalid default: ${copy.app.settings.mustBeOneOfColors("Tint")}`);
});

test("merging quick Stage changes takes whole minutes from 0 to 60", () => {
  for (const value of [0, 5, 60]) {
    expect(parseSettingsPatch(settingDefinitions, { stageGraceMinutes: value })).toEqual({ ok: true, value: { stageGraceMinutes: value } });
  }
  for (const value of [-1, 61, 2.5]) {
    expect(parseSettingsPatch(settingDefinitions, { stageGraceMinutes: value })).toMatchObject({ ok: false, errors: { stageGraceMinutes: expect.any(String) } });
  }
});

test("Quiet After takes whole days from 1 to 60, starting at 7, with no way to turn it off", () => {
  expect(settingDefinitions.quietDays.default).toBe(7);
  for (const value of [1, 7, 60]) {
    expect(parseSettingsPatch(settingDefinitions, { quietDays: value })).toEqual({ ok: true, value: { quietDays: value } });
  }
  for (const value of [0, 61, 1.5, null]) {
    expect(parseSettingsPatch(settingDefinitions, { quietDays: value })).toMatchObject({ ok: false, errors: { quietDays: expect.any(String) } });
  }
});

test("a number setting's error starts with the setting's label", () => {
  for (const key of ["stageGraceMinutes", "quietDays"] as const) {
    const result = parseSettingsPatch(settingDefinitions, { [key]: 999 });
    expect(result.ok ? null : result.errors?.[key]?.startsWith(`${settingDefinitions[key].label} `)).toBe(true);
  }
});

test("a time setting takes a 24-hour time as HH:MM and refuses the rest at its key", () => {
  const times = defineSettings({ at: { kind: "time", label: "At", default: "08:30" } });
  for (const value of ["00:00", "08:30", "23:59"]) {
    expect(parseSettingsPatch(times, { at: value })).toEqual({ ok: true, value: { at: value } });
  }
  for (const value of ["24:00", "8:30", "08:60", "08:30:00", "", null, 830]) {
    expect(parseSettingsPatch(times, { at: value })).toMatchObject({ ok: false, errors: { at: copy.app.settings.mustBeTime("At") } });
  }
});

test("a time setting with an invalid default is rejected when defined", () => {
  expect(() => defineSettings({ at: { kind: "time", label: "At", default: "25:00" } })).toThrow(`setting at has an invalid default: ${copy.app.settings.mustBeTime("At")}`);
});

test("each Notification kind brings its own on/off setting, on by default", () => {
  expect(notificationKinds.map((kind) => kind.slug).sort()).toEqual(["blockStart", "digest", "followUpDue", "planned", "quiet", "reminderDue"]);
  for (const kind of notificationKinds) {
    const definition = settingDefinitions[kind.setting.key];
    expect(definition).toMatchObject({ kind: "boolean", label: kind.setting.label, default: true });
  }
});

test("the digest goes at 08:30 and a planned interaction reminds 1 hour before unless changed", () => {
  expect(settingDefinitions.digestTime.default).toBe("08:30");
  expect(settingDefinitions.reminderLead.default).toBe(60);
  expect(parseSettingsPatch(settingDefinitions, { digestTime: "07:05", reminderLead: 1440 })).toEqual({
    ok: true,
    value: { digestTime: "07:05", reminderLead: 1440 },
  });
  for (const reminderLead of [0, 45]) expect(parseSettingsPatch(settingDefinitions, { reminderLead })).toMatchObject({ ok: true });
  for (const reminderLead of [-1, 2.5, "45"]) expect(parseSettingsPatch(settingDefinitions, { reminderLead })).toMatchObject({ ok: false, errors: { reminderLead: expect.any(String) } });
});

test("Digest Days takes one or more different weekdays, all of them unless changed", () => {
  expect(settingDefinitions.digestDays.default).toHaveLength(7);
  expect(parseSettingsPatch(settingDefinitions, { digestDays: [0, 1, 4] })).toEqual({ ok: true, value: { digestDays: [0, 1, 4] } });
  for (const digestDays of [[], [7], [-1], [1, 1], ["1"], "1", null])
    expect(parseSettingsPatch(settingDefinitions, { digestDays })).toMatchObject({ ok: false, errors: { digestDays: expect.any(String) } });
});

test("each palette list outside its own section has a Color setting, off by default; Colors and Stages have none", () => {
  expect(optionListColorSettings).toEqual({
    organizationKindsColor: { kind: "boolean", label: copy.app.settings.listColor(copy.terms.organizationKind.title.many), default: false },
    contactKindsColor: { kind: "boolean", label: copy.app.settings.listColor(copy.terms.contactKind.title.many), default: false },
    locationsColor: { kind: "boolean", label: copy.app.settings.listColor(copy.terms.location.title.many), default: false },
    rolesColor: { kind: "boolean", label: copy.app.settings.listColor(copy.terms.role.title.many), default: false },
    hiringRolesColor: { kind: "boolean", label: copy.app.settings.listColor(copy.terms.hiringRole.title.many), default: false },
    mediumsColor: { kind: "boolean", label: copy.app.settings.listColor(copy.terms.medium.title.many), default: false },
  });
  for (const key of Object.keys(optionListColorSettings)) expect(settingDefinitions).toHaveProperty(key);
  expect(optionListColorKey("organization-kinds")).toBe("organizationKindsColor");
  for (const slug of ["palette", "stages", "0190a1b2-0000-7000-8000-0000000000ff"]) expect(optionListColorKey(slug)).toBeUndefined();
  expect(optionLists.map((list) => optionListColorKey(list.slug)).filter(Boolean)).toEqual(Object.keys(optionListColorSettings));
});

test("every setting that can follow the system lists System last", () => {
  const following = Object.values(settingDefinitions).flatMap((definition) =>
    definition.kind === "select" && definition.options.some((option) => option.value === "system") ? [definition.options.map((option) => option.value)] : [],
  );

  expect(following.length).toBeGreaterThanOrEqual(2);
  for (const values of following) expect(values.at(-1)).toBe("system");
});

test("the Calendar opens on Week, its week starts on Monday, shows 08:00 to 22:00 and snaps to 15 minutes unless changed", () => {
  expect(calendarSettingKeys).toEqual(["calendarView", "weekStart", "calendarFrom", "calendarTo", "calendarSnap"]);
  expect(calendarSettingKeys.map((key) => settingDefaults[key])).toEqual(["week", "monday", "08:00", "22:00", "15"]);
  expect(settingDefinitions.calendarView.options.map((option) => option.value)).toEqual(["day", "week", "month", "list"]);
  expect(settingDefinitions.weekStart.options.map((option) => option.value)).toEqual(["sunday", "monday"]);
  expect(settingDefinitions.calendarSnap.options.map((option) => option.value)).toEqual(["5", "10", "15", "30"]);
  expect(parseSettingsPatch(settingDefinitions, { calendarFrom: "25:00" })).toMatchObject({ ok: false, errors: { calendarFrom: expect.any(String) } });
});

test("Day Ends not after Day Starts is an error at whichever of the two the patch named, and none when it named neither", () => {
  const message = copy.app.settings.calendar.endsAfterStarts;
  const backwards = { ...settingDefaults, calendarFrom: "18:00", calendarTo: "09:00" };

  expect(settingsPairErrors(settingDefaults, ["calendarTo"])).toEqual({});
  expect(settingsPairErrors(backwards, ["calendarTo"])).toEqual({ calendarTo: message });
  expect(settingsPairErrors(backwards, ["calendarFrom"])).toEqual({ calendarFrom: message });
  expect(settingsPairErrors({ ...backwards, calendarTo: "18:00" }, ["calendarFrom", "calendarTo"])).toEqual({ calendarFrom: message, calendarTo: message });
  expect(settingsPairErrors(backwards, ["theme"])).toEqual({});
});
