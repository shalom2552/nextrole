import { copy, deleteRecordsPath, exportPath, externalBusyQuery, externalCalendarPath, externalCalendarSyncPath, externalCalendarsPath, resetPath } from "@nextrole/shared";
import { afterEach, describe, expect, test } from "vitest";
import { countStatements, createTestApp, type TestApp } from "../test-app.js";
import type { ExternalFetcher } from "./external-fetch.js";

const secretUrl = "https://calendar.google.com/calendar/ical/me%40example.com/private-supersecret123/basic.ics";
const secondUrl = "webcal://p42-caldav.icloud.com/published/2/another-secret-token";

const sampleIcs = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-CALNAME:Personal",
  "BEGIN:VEVENT",
  "UID:dentist-1",
  "SUMMARY:Dentist",
  "DTSTART:20261210T153000Z",
  "DTEND:20261210T163000Z",
  "END:VEVENT",
  "BEGIN:VEVENT",
  "UID:ooo-1",
  "SUMMARY:Out of Office",
  "DTSTART;VALUE=DATE:20261211",
  "DTEND;VALUE=DATE:20261213",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

const updatedIcs = [
  "BEGIN:VCALENDAR",
  "VERSION:2.0",
  "X-WR-CALNAME:Work",
  "BEGIN:VEVENT",
  "UID:standup-1",
  "SUMMARY:Team Standup",
  "DTSTART:20261210T090000Z",
  "DTEND:20261210T093000Z",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

const apps: TestApp[] = [];

async function start(fetcher: ExternalFetcher, now = () => new Date("2026-12-10T12:00:00.000Z")) {
  const testApp = await createTestApp({ externalFetcher: fetcher, now });
  apps.push(testApp);
  return testApp;
}

afterEach(async () => {
  while (apps.length > 0) await apps.pop()?.close();
});

describe("connected calendar routes", () => {
  test("adds multiple calendars, masks secret URLs, serves busy times in one query, and supports rename, replace and remove", async () => {
    const { app } = await start(async (url) => {
      if (url.includes("icloud.com")) return { ok: true, notModified: false, body: updatedIcs, etag: '"w1"', lastModified: null };
      return { ok: true, notModified: false, body: sampleIcs, etag: '"p1"', lastModified: null };
    });

    const added = await app.inject({ method: "POST", url: externalCalendarsPath, payload: { url: secretUrl } });
    expect(added.statusCode).toBe(200);
    const first = added.json().data;
    expect(first).toMatchObject({
      name: "Personal",
      source: copy.app.settings.calendar.connected.sources.google,
      host: "calendar.google.com",
      lastError: null,
    });
    expect(JSON.stringify(first)).not.toContain("private-supersecret123");

    const addedSecond = await app.inject({ method: "POST", url: externalCalendarsPath, payload: { url: secondUrl, name: "Work iCloud" } });
    expect(addedSecond.statusCode).toBe(200);
    const second = addedSecond.json().data;
    expect(second.name).toBe("Work iCloud");
    expect(second.source).toBe(copy.app.settings.calendar.connected.sources.icloud);

    const listed = await app.inject({ method: "GET", url: externalCalendarsPath });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().items).toHaveLength(2);
    expect(listed.body).not.toContain("private-supersecret123");
    expect(listed.body).not.toContain("another-secret-token");

    const range = { from: "2026-12-07", to: "2026-12-13", timeZone: "UTC", weekStart: "monday" as const };
    const statements = await countStatements(() => app.inject({ method: "GET", url: externalBusyQuery(range) }));
    expect(statements).toBe(1);

    const busy = await app.inject({ method: "GET", url: externalBusyQuery(range) });
    expect(busy.statusCode).toBe(200);
    expect(
      busy
        .json()
        .items.map((item: { title: string; day: string; allDay: boolean; calendarName: string }) => ({ title: item.title, day: item.day, allDay: item.allDay, calendarName: item.calendarName })),
    ).toEqual([
      { title: "Team Standup", day: "2026-12-10", allDay: false, calendarName: "Work iCloud" },
      { title: "Dentist", day: "2026-12-10", allDay: false, calendarName: "Personal" },
      { title: "Out of Office", day: "2026-12-11", allDay: true, calendarName: "Personal" },
      { title: "Out of Office", day: "2026-12-12", allDay: true, calendarName: "Personal" },
    ]);

    const renamed = await app.inject({ method: "PATCH", url: externalCalendarPath(first.id), payload: { name: "Home" } });
    expect(renamed.statusCode).toBe(200);
    expect(renamed.json().data.name).toBe("Home");

    const removed = await app.inject({ method: "DELETE", url: externalCalendarPath(first.id) });
    expect(removed.statusCode).toBe(200);

    const afterRemove = await app.inject({ method: "GET", url: externalBusyQuery(range) });
    expect(afterRemove.json().items).toHaveLength(1);
    expect(afterRemove.json().items[0].title).toBe("Team Standup");
  });

  test("keeps cached events and records a clear error when sync fails", async () => {
    let fail = false;
    let currentTime = new Date("2026-12-10T12:00:00.000Z");
    const { app } = await start(
      async () => {
        if (fail) return { ok: false, message: copy.server.externalCalendar.unreachableError };
        return { ok: true, notModified: false, body: sampleIcs, etag: '"v1"', lastModified: null };
      },
      () => currentTime,
    );

    const added = await app.inject({ method: "POST", url: externalCalendarsPath, payload: { url: secretUrl } });
    const id = added.json().data.id as string;

    fail = true;
    currentTime = new Date("2026-12-10T12:30:00.000Z");
    const synced = await app.inject({ method: "POST", url: externalCalendarSyncPath(id), payload: {} });
    expect(synced.statusCode).toBe(200);
    expect(synced.json().data.lastError).toBe(copy.server.externalCalendar.unreachableError);
    expect(synced.json().data.lastSyncedAt).toBe("2026-12-10T12:00:00.000Z");
    expect(synced.json().data.lastFetchedAt).toBe("2026-12-10T12:30:00.000Z");

    const range = { from: "2026-12-07", to: "2026-12-13", timeZone: "UTC", weekStart: "monday" as const };
    const busy = await app.inject({ method: "GET", url: externalBusyQuery(range) });
    expect(busy.statusCode).toBe(200);
    expect(busy.json().items.some((item: { title: string }) => item.title === "Dentist")).toBe(true);
  });

  test("leaves secret URLs and events out of the undo journal and export, keeps them on deleteRecords, and clears them on reset", async () => {
    const { app } = await start(async () => ({ ok: true, notModified: false, body: sampleIcs, etag: '"v1"', lastModified: null }));

    const added = await app.inject({ method: "POST", url: externalCalendarsPath, payload: { url: secretUrl } });
    expect(added.statusCode).toBe(200);

    const undo = await app.inject({ method: "POST", url: "/api/changes/undo-latest", payload: {} });
    expect(undo.statusCode).toBe(200);
    expect(undo.json()).toHaveProperty("nothing");

    const exported = await app.inject({ method: "GET", url: exportPath });
    expect(exported.statusCode).toBe(200);
    expect(exported.body).not.toContain("private-supersecret123");
    expect(exported.body).not.toContain("external_calendars");
    expect(exported.body).not.toContain("external_calendar_events");
    expect(exported.body).not.toContain("Dentist");

    const deletedRecords = await app.inject({ method: "POST", url: deleteRecordsPath, payload: {} });
    expect(deletedRecords.statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: externalCalendarsPath })).json().items).toHaveLength(1);

    const reset = await app.inject({ method: "POST", url: resetPath, payload: {} });
    expect(reset.statusCode).toBe(200);
    expect((await app.inject({ method: "GET", url: externalCalendarsPath })).json().items).toHaveLength(0);
  });

  test("refuses duplicate URLs and unreachable URLs at the field", async () => {
    const { app } = await start(async (url) => {
      if (url.includes("broken")) return { ok: false, message: copy.server.externalCalendar.unreachableError };
      return { ok: true, notModified: false, body: sampleIcs, etag: null, lastModified: null };
    });

    const broken = await app.inject({ method: "POST", url: externalCalendarsPath, payload: { url: "https://broken.example/cal.ics" } });
    expect(broken.statusCode).toBe(400);
    expect(broken.json().errors).toEqual({ url: copy.server.externalCalendar.unreachableError });

    expect((await app.inject({ method: "POST", url: externalCalendarsPath, payload: { url: secretUrl } })).statusCode).toBe(200);
    const duplicate = await app.inject({ method: "POST", url: externalCalendarsPath, payload: { url: secretUrl } });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().errors).toEqual({ url: copy.server.externalCalendar.duplicateError });
  });
});
