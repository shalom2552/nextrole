import { blockType, copy, type DatedItem, type ExternalCalendar, type ExternalCalendarEvent, externalBusyPath, externalCalendarSyncPath, externalCalendarsPath, wallInstant } from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import { api } from "../entities/entity-pages-fixtures";
import { at, calendarPageHooks, onPhone, openCalendar, zone } from "./calendar-page-fixtures";
import { headBusy, placeSchedule, shortestMinutes } from "./layout";

calendarPageHooks();

const personalCal: ExternalCalendar = {
  id: "01960000-0000-7000-8000-000000000010",
  name: "Personal",
  source: copy.app.settings.calendar.connected.sources.google,
  host: "calendar.google.com",
  lastFetchedAt: "2026-12-09T11:32:00.000Z",
  lastSyncedAt: "2026-12-09T11:32:00.000Z",
  lastError: null,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-09T11:32:00.000Z",
};

const dentist: ExternalCalendarEvent = {
  id: "evt-1",
  calendarId: personalCal.id,
  calendarName: personalCal.name,
  title: "Dentist",
  day: "2026-12-07",
  startAt: at("2026-12-07", 9),
  endAt: at("2026-12-07", 10, 30),
  allDay: false,
  location: "123 Main St",
  description: "Bring insurance card and see https://clinic.example.com/prep",
  url: "https://clinic.example.com/visit",
};

const vacation: ExternalCalendarEvent = {
  id: "evt-2",
  calendarId: personalCal.id,
  calendarName: personalCal.name,
  title: "Conference",
  day: "2026-12-08",
  startAt: "2026-12-08T00:00:00.000Z",
  endAt: "2026-12-09T00:00:00.000Z",
  allDay: true,
  location: null,
  description: null,
  url: null,
};

describe("placeSchedule and headBusy", () => {
  test("places overlapping native items and external events side by side and separates all-day events", () => {
    const days = ["2026-12-07", "2026-12-08"];
    const nativeBlock: DatedItem = {
      type: blockType.slug,
      id: "blk-1",
      title: "Outreach",
      field: "times",
      day: "2026-12-07",
      at: at("2026-12-07", 9),
      end: at("2026-12-07", 10),
      color: null,
    };
    const overlap: ExternalCalendarEvent = {
      id: "evt-3",
      calendarId: personalCal.id,
      calendarName: personalCal.name,
      title: "Gym",
      day: "2026-12-07",
      startAt: wallInstant("2026-12-07", 9 * 60 + 30, zone),
      endAt: wallInstant("2026-12-07", 11 * 60, zone),
      allDay: false,
      location: null,
      description: null,
      url: null,
    };

    const { timed, busy } = placeSchedule([nativeBlock], [dentist, overlap, vacation], days, zone, shortestMinutes);
    expect(timed.get("2026-12-07")?.map((each) => ({ title: each.item.title, lane: each.lane, lanes: each.lanes }))).toEqual([{ title: "Outreach", lane: 0, lanes: 3 }]);
    expect(busy.get("2026-12-07")?.map((each) => ({ title: each.event.title, lane: each.lane, lanes: each.lanes }))).toEqual([
      { title: "Dentist", lane: 1, lanes: 3 },
      { title: "Gym", lane: 2, lanes: 3 },
    ]);
    expect(busy.get("2026-12-08")).toEqual([]);

    const allDay = headBusy([dentist, vacation], days);
    expect(allDay.get("2026-12-07")).toEqual([]);
    expect(allDay.get("2026-12-08")?.map((each) => each.title)).toEqual(["Conference"]);
  });

  test("keeps an event with no length and gives it a lane at the shortest height", () => {
    const pickup = { ...dentist, id: "evt-4", title: "Pickup", endAt: dentist.startAt };
    const soon = { ...dentist, id: "evt-5", title: "Call", startAt: at("2026-12-07", 9, 15), endAt: at("2026-12-07", 10) };
    const { busy } = placeSchedule([], [pickup, soon], ["2026-12-07"], zone, shortestMinutes);
    expect(busy.get("2026-12-07")?.map((each) => ({ title: each.event.title, top: each.span.top, lane: each.lane, lanes: each.lanes }))).toEqual([
      { title: "Pickup", top: 9 * 60, lane: 0, lanes: 2 },
      { title: "Call", top: 9 * 60 + 15, lane: 1, lanes: 2 },
    ]);
  });
});

describe("Calendar with connected calendars", () => {
  function serveExternal(calendars: ExternalCalendar[], busy: ExternalCalendarEvent[] | "fail", onSync?: (id: string) => ExternalCalendar) {
    const base = api.fetch.getMockImplementation();
    api.fetch.mockImplementation(async (url, init) => {
      if (url === externalCalendarsPath) return Response.json({ items: calendars });
      if (init?.method === "POST") {
        const matched = calendars.find((calendar) => url === externalCalendarSyncPath(calendar.id));
        if (matched) return Response.json({ data: onSync ? onSync(matched.id) : matched });
      }
      if (url.startsWith(`${externalBusyPath}?`)) {
        if (busy === "fail") return Response.json({ message: copy.common.unexpectedError }, { status: 500 });
        return Response.json({ items: busy });
      }
      return base ? base(url, init) : Response.json([]);
    });
  }

  test("places busy bands side by side with overlapping Blocks, opens read-only details, syncs in place, and toggles in Show", async () => {
    const synced: string[] = [];
    serveExternal([personalCal], [dentist, vacation], (id) => {
      synced.push(id);
      return { ...personalCal, lastSyncedAt: "2026-12-09T12:15:00.000Z" };
    });

    await openCalendar();
    const busyBand = (await screen.findByText("Dentist")).closest<HTMLButtonElement>("[data-slot=calendar-busy]");
    expect(busyBand).not.toBeNull();
    expect(screen.getByText("Conference").closest("[data-slot=calendar-busy-chip]")).not.toBeNull();

    const blockButton = screen.getByRole("button", { name: /^Outreach, / });
    expect(blockButton.style.getPropertyValue("--item-lanes")).toBe("2");
    expect(busyBand?.style.getPropertyValue("--item-lanes")).toBe("2");

    fireEvent.click(blockButton);
    await screen.findByRole("dialog", { name: "Outreach" });

    fireEvent.click(busyBand as HTMLButtonElement);
    const panel = await screen.findByRole("dialog", { name: "Dentist" });
    expect(screen.queryByRole("dialog", { name: "Outreach" })).toBeNull();
    expect(within(panel).getByText("123 Main St")).toBeTruthy();
    expect(within(panel).getByRole("link", { name: /clinic\.example\.com\/visit/ })).toBeTruthy();
    expect(within(panel).getByRole("link", { name: "https://clinic.example.com/prep" })).toBeTruthy();
    fireEvent.click(within(panel).getByRole("button", { name: copy.common.close }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Dentist" })).toBeNull());

    const syncButton = screen.getByRole("button", { name: new RegExp(`^${copy.calendar.connectedCalendars}, `) });
    fireEvent.click(syncButton);
    await waitFor(() => expect(synced).toEqual([personalCal.id]));
    await screen.findByText(copy.app.settings.calendar.connected.syncedToast);

    fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
    const toggle = await screen.findByRole("checkbox", { name: "Personal" });
    fireEvent.click(toggle);
    await waitFor(() => expect(screen.queryByText("Dentist")).toBeNull());
  });

  test.each([
    ["the week is turned", () => fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextWeek, hidden: true }))],
    ["Month is picked", () => fireEvent.click(screen.getByRole("radio", { name: copy.calendar.monthView, hidden: true }))],
    [
      "its calendar is hidden",
      async () => {
        fireEvent.click(screen.getByRole("button", { name: copy.calendar.show, hidden: true }));
        fireEvent.click(await screen.findByRole("checkbox", { name: "Personal", hidden: true }));
      },
    ],
  ])("closes an open event once %s", async (_case, leave) => {
    serveExternal([personalCal], [dentist]);
    await openCalendar();
    fireEvent.click(await screen.findByRole("button", { name: /^Dentist, / }));
    await screen.findByRole("dialog", { name: "Dentist" });
    await leave();
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Dentist" })).toBeNull());
  });

  test("keeps an open event open and marked through a sync", async () => {
    serveExternal([personalCal], [dentist]);
    await openCalendar();
    const band = await screen.findByRole("button", { name: /^Dentist, / });
    fireEvent.click(band);
    await screen.findByRole("dialog", { name: "Dentist" });
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.calendar.connectedCalendars}, `), hidden: true }));
    await screen.findByText(copy.app.settings.calendar.connected.syncedToast);
    expect(screen.getByRole("dialog", { name: "Dentist" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Dentist, /, hidden: true }).hasAttribute("data-selected")).toBe(true);
  });

  test("names an event with no length by its one time", async () => {
    serveExternal([personalCal], [{ ...dentist, endAt: dentist.startAt }]);
    await openCalendar();
    expect(await screen.findByRole("button", { name: "Dentist, Personal, 9:00 AM" })).toBeTruthy();
  });

  test("Month says where connected calendars show", async () => {
    serveExternal([personalCal], [dentist]);
    await openCalendar("/calendar?view=month");
    fireEvent.click(await screen.findByRole("button", { name: copy.calendar.show }));
    expect(await screen.findByText(copy.calendar.leftOut(true, true) as string)).toBeTruthy();
  });

  test("links the sync status to Calendar settings when a connected calendar failed", async () => {
    serveExternal([{ ...personalCal, lastError: copy.server.externalCalendar.unreachableError }], [dentist]);
    await openCalendar();
    const syncLink = await screen.findByRole("link", { name: new RegExp(`^${copy.calendar.connectedCalendars}, `) });
    expect(syncLink.getAttribute("href")).toBe("/settings/calendar");
  });

  test("shows busy bands on phone Day view and hides toolbar sync status", async () => {
    serveExternal([personalCal], [dentist]);
    await onPhone(async () => {
      await openCalendar("/calendar?day=2026-12-07");
      await screen.findByText("Dentist");
      expect(screen.queryByRole("button", { name: new RegExp(`^${copy.calendar.connectedCalendars}, `) })).toBeNull();
      expect(screen.queryByRole("link", { name: new RegExp(`^${copy.calendar.connectedCalendars}, `) })).toBeNull();
    });
  });

  test("offers the way to a failed calendar in the phone's Show sheet", async () => {
    serveExternal([{ ...personalCal, lastError: copy.server.externalCalendar.unreachableError }], [dentist]);
    await onPhone(async () => {
      await openCalendar("/calendar?day=2026-12-07");
      await screen.findByText("Dentist");
      fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
      expect((await screen.findByRole("link", { name: copy.calendar.syncFailed })).getAttribute("href")).toBe("/settings/calendar");
    });
  });

  test("keeps the synced calendars when one of them cannot be reached, and says so", async () => {
    const work = { ...personalCal, id: "01960000-0000-7000-8000-000000000011", name: "Work" };
    serveExternal([personalCal, work], [dentist], (id) => {
      if (id === work.id) throw new TypeError("offline");
      return { ...personalCal, lastSyncedAt: "2026-12-09T12:15:00.000Z" };
    });
    await openCalendar();
    const button = await screen.findByRole("button", { name: new RegExp(`^${copy.calendar.connectedCalendars}, `) });
    const before = button.getAttribute("aria-label");
    fireEvent.click(button);
    await waitFor(() => expect(button.getAttribute("aria-label")).not.toBe(before));
    expect(screen.queryByText(copy.app.settings.calendar.connected.syncedToast)).toBeNull();
  });

  test("keeps the Calendar working when busy times fail to load, and says so on the sync button", async () => {
    serveExternal([personalCal], "fail");
    await openCalendar();
    expect(await screen.findByRole("button", { name: /^Outreach, / })).toBeTruthy();
    expect(await screen.findByRole("button", { name: `${copy.calendar.connectedCalendars}, ${copy.calendar.syncFailed}` })).toBeTruthy();
    expect(screen.queryByText(copy.calendar.loadError)).toBeNull();
  });

  test("Sync Failed over busy times that did not load reads them again, and claims no sync", async () => {
    const onSync = vi.fn(() => personalCal);
    serveExternal([personalCal], "fail", onSync);
    await openCalendar();
    const failed = await screen.findByRole("button", { name: `${copy.calendar.connectedCalendars}, ${copy.calendar.syncFailed}` });
    serveExternal([personalCal], [dentist], onSync);
    fireEvent.click(failed);

    expect(await screen.findByText("Dentist")).toBeTruthy();
    expect(onSync).not.toHaveBeenCalled();
    expect(screen.queryByText(copy.app.settings.calendar.connected.syncedToast)).toBeNull();
    expect(screen.queryByRole("button", { name: `${copy.calendar.connectedCalendars}, ${copy.calendar.syncFailed}` })).toBeNull();
  });
});
