import { changeLabel, copy, notificationKinds, optionListColorSettings, settingDefinitions } from "@nextrole/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { createTestApp, type TestApp } from "../test-app.js";

const defaults = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default]));

let testApp: TestApp;

beforeAll(async () => {
  testApp = await createTestApp();
});

afterAll(async () => {
  await testApp.close();
});

test("settings start at their defaults", async () => {
  const response = await testApp.app.inject({ method: "GET", url: "/api/settings" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual(defaults);
});

test("a patch updates the settings it names", async () => {
  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { accentColor: "blue" } });

  expect(response.statusCode).toBe(200);
  expect(response.json().data).toEqual({ ...defaults, accentColor: "blue" });
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json()).toEqual({ ...defaults, accentColor: "blue" });
});

test("an invalid patch is rejected with a message and the error at its key", async () => {
  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { accentColor: "nope" } });
  const message = copy.app.settings.mustBeOneOfColors(copy.app.settings.accentColor.label);

  expect(response.statusCode).toBe(400);
  expect(response.json()).toEqual({ message, errors: { accentColor: message } });
});

test("a patch to the value already set writes no change", async () => {
  await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { accentColor: "green" } });

  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { accentColor: "green" } });

  expect(response.statusCode).toBe(200);
  expect(response.json().change).toBeNull();
});

test("Quiet After saves whole days from 1 to 60 and refuses the rest at its key", async () => {
  const patch = (quietDays: unknown) => testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { quietDays } });

  expect((await patch(60)).json().data.quietDays).toBe(60);
  for (const value of [0, 61, 2.5]) {
    const refused = await patch(value);
    expect(refused.statusCode).toBe(400);
    expect(refused.json().message).toEqual(expect.any(String));
  }
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json().quietDays).toBe(60);
});

test("Digest Time saves a 24-hour time and refuses anything else at its key", async () => {
  const patch = (digestTime: unknown) => testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { digestTime } });

  expect((await patch("07:45")).json().data.digestTime).toBe("07:45");
  for (const value of ["7:45", "24:00", "07:45:00", null]) {
    const refused = await patch(value);
    expect(refused.statusCode).toBe(400);
    const message = copy.app.settings.mustBeTime(copy.app.settings.notifications.digestTime.label);
    expect(refused.json()).toEqual({ message, errors: { digestTime: message } });
  }
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json().digestTime).toBe("07:45");
});

test("Digest Days saves its weekdays as one change named for it, and refuses none at its key", async () => {
  const patch = (digestDays: unknown) => testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { digestDays } });

  const saved = await patch([0, 1, 2, 3, 4]);
  expect(saved.json()).toMatchObject({ data: { digestDays: [0, 1, 2, 3, 4] }, change: { label: changeLabel.changedFields([copy.app.settings.notifications.digestDays.fullLabel]) } });
  expect((await patch([0, 1, 2, 3, 4])).json().change).toBeNull();

  const refused = await patch([]);
  expect(refused.statusCode).toBe(400);
  expect(Object.keys(refused.json().errors)).toEqual(["digestDays"]);
  await testApp.app.inject({ method: "POST", url: `/api/changes/${saved.json().change.id}/undo` });
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json().digestDays).toEqual(defaults.digestDays);
});

test("each Notification toggle and the reminder lead save, one change each", async () => {
  for (const kind of notificationKinds) {
    const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { [kind.setting.key]: false } });
    expect(response.json().data[kind.setting.key]).toBe(false);
    expect(response.json().change).not.toBeNull();
  }
  const lead = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { reminderLead: 2880 } });
  expect(lead.json().data.reminderLead).toBe(2880);
  expect(lead.json().change).not.toBeNull();
});

test("every list's Color starts off and turns on as one change named for the list", async () => {
  const settings = (await testApp.app.inject({ method: "GET", url: "/api/settings" })).json();
  for (const key of Object.keys(optionListColorSettings)) expect(settings[key], key).toBe(false);

  const response = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { mediumsColor: true } });

  expect(response.json()).toMatchObject({
    data: { mediumsColor: true },
    change: { label: copy.changes.changedWhole(copy.app.settings.listColor(copy.terms.medium.title.many), "changed") },
  });
  await testApp.app.inject({ method: "POST", url: `/api/changes/${response.json().change.id}/undo` });
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json().mediumsColor).toBe(false);
});

test("Day Ends not after Day Starts is refused at the field the patch named, and nothing is saved", async () => {
  const patch = (payload: object) => testApp.app.inject({ method: "PATCH", url: "/api/settings", payload });
  const message = copy.app.settings.calendar.endsAfterStarts;

  const late = await patch({ calendarFrom: "22:00" });
  expect(late.statusCode).toBe(400);
  expect(late.json()).toEqual({ message, errors: { calendarFrom: message } });
  expect((await patch({ calendarTo: "07:30" })).json().errors).toEqual({ calendarTo: message });
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json()).toMatchObject({ calendarFrom: "08:00", calendarTo: "22:00" });

  const both = await patch({ calendarFrom: "06:00", calendarTo: "20:00" });
  expect(both.statusCode).toBe(200);
  expect(both.json().data).toMatchObject({ calendarFrom: "06:00", calendarTo: "20:00" });
});

test("Default View starts on Week, saves Day as one change, and refuses anything else at its key", async () => {
  expect(defaults.calendarView).toBe("week");
  const saved = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { calendarView: "day" } });
  expect(saved.statusCode, saved.body).toBe(200);
  expect(saved.json().change.label).toBe(changeLabel.changedFields([copy.app.settings.calendar.calendarView.label]));
  expect((await testApp.app.inject({ method: "GET", url: "/api/settings" })).json().calendarView).toBe("day");

  const refused = await testApp.app.inject({ method: "PATCH", url: "/api/settings", payload: { calendarView: "year" } });
  expect(refused.statusCode).toBe(400);
  expect(Object.keys(refused.json().errors)).toEqual(["calendarView"]);
});
