import { copy, type ExternalCalendar, externalCalendarPath, externalCalendarSyncPath, externalCalendarsPath } from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import { api, openAddress, resetPage } from "../entities/entity-pages-fixtures";
import { setup } from "./calendar-page-fixtures";

const words = copy.app.settings.calendar.connected;

function makeCalendar(overrides: Partial<ExternalCalendar> = {}): ExternalCalendar {
  return {
    id: "01960000-0000-7000-8000-000000000001",
    name: "Personal",
    source: words.sources.google,
    host: "calendar.google.com",
    lastFetchedAt: "2026-12-10T10:30:00.000Z",
    lastSyncedAt: "2026-12-10T10:30:00.000Z",
    lastError: null,
    createdAt: "2026-12-10T10:00:00.000Z",
    updatedAt: "2026-12-10T10:30:00.000Z",
    ...overrides,
  };
}

beforeEach(() => {
  setup();
});

afterEach(() => {
  resetPage();
});

describe("ExternalCalendarsGroup in Settings", () => {
  test("adds, syncs, edits and removes connected calendars", async () => {
    let calendars: ExternalCalendar[] = [];
    const created = makeCalendar();
    const base = api.fetch.getMockImplementation();

    api.fetch.mockImplementation(async (url, init) => {
      const method = init?.method ?? "GET";
      if (url === externalCalendarsPath && method === "GET") return Response.json({ items: calendars });
      if (url === externalCalendarsPath && method === "POST") {
        const body = JSON.parse(String(init?.body ?? "{}")) as { url?: string };
        if (!body.url) {
          const message = copy.server.externalCalendar.urlRequiredError;
          return Response.json({ message, errors: { url: message } }, { status: 400 });
        }
        calendars = [created];
        return Response.json({ data: created });
      }
      if (url === externalCalendarSyncPath(created.id) && method === "POST") {
        const failed = { ...created, lastError: copy.server.externalCalendar.unreachableError };
        calendars = [failed];
        return Response.json({ data: failed });
      }
      if (url === externalCalendarPath(created.id) && method === "PATCH") {
        const renamed = { ...created, name: "Home", lastError: null };
        calendars = [renamed];
        return Response.json({ data: renamed });
      }
      if (url === externalCalendarPath(created.id) && method === "DELETE") {
        calendars = [];
        return Response.json({ ok: true });
      }
      return base ? base(url, init) : Response.json([]);
    });

    await openAddress("/settings/calendar");
    const addRow = await screen.findByRole("button", { name: words.add });
    fireEvent.click(addRow);

    const dialog = await screen.findByRole("dialog", { name: words.add });
    fireEvent.click(within(dialog).getByRole("button", { name: copy.common.add }));
    await within(dialog).findByText(copy.server.externalCalendar.urlRequiredError);

    fireEvent.change(within(dialog).getByLabelText(words.urlLabel), { target: { value: "https://calendar.google.com/calendar/ical/me/private/basic.ics" } });
    fireEvent.click(within(dialog).getByRole("button", { name: copy.common.add }));

    await screen.findByText("Personal");

    fireEvent.click(screen.getByRole("button", { name: words.syncNow }));
    await screen.findByText(copy.server.externalCalendar.unreachableError);

    fireEvent.click(screen.getByRole("button", { name: copy.common.moreActions }));
    fireEvent.click(await screen.findByRole("menuitem", { name: words.edit }));
    const editDialog = await screen.findByRole("dialog", { name: words.editTitle });
    fireEvent.change(within(editDialog).getByLabelText(words.nameLabel), { target: { value: "Home" } });
    fireEvent.click(within(editDialog).getByRole("button", { name: copy.common.save }));
    await screen.findByText("Home");

    fireEvent.click(screen.getByRole("button", { name: copy.common.moreActions }));
    fireEvent.click(await screen.findByRole("menuitem", { name: words.remove }));
    const confirm = await screen.findByRole("alertdialog", { name: words.removeTitle("Home") });
    fireEvent.click(within(confirm).getByRole("button", { name: words.remove }));
    await waitFor(() => expect(screen.queryByText("Home")).toBeNull());
  });

  test("each calendar shows its own sync, and an emptied name is sent so the feed's name returns", async () => {
    const both = [makeCalendar(), makeCalendar({ id: "01960000-0000-7000-8000-000000000002", name: "Work" })];
    const patches: unknown[] = [];
    const base = api.fetch.getMockImplementation();
    api.fetch.mockImplementation(async (url, init) => {
      if (url === externalCalendarsPath) return Response.json({ items: both });
      if (both.some(({ id }) => url === externalCalendarSyncPath(id))) return new Promise<Response>(() => {});
      if (init?.method === "PATCH") {
        patches.push(JSON.parse(String(init.body)));
        return Response.json({ data: both[0] });
      }
      return base ? base(url, init) : Response.json([]);
    });
    await openAddress("/settings/calendar");
    const buttons = await screen.findAllByRole<HTMLButtonElement>("button", { name: words.syncNow });
    for (const button of buttons) fireEvent.click(button);
    await waitFor(() => expect(buttons.map(({ disabled }) => disabled)).toEqual([true, true]));

    fireEvent.click(screen.getAllByRole("button", { name: copy.common.moreActions })[0] as HTMLElement);
    fireEvent.click(await screen.findByRole("menuitem", { name: words.edit }));
    const dialog = await screen.findByRole("dialog", { name: words.editTitle });
    fireEvent.change(within(dialog).getByLabelText(words.nameLabel), { target: { value: "" } });
    fireEvent.click(within(dialog).getByRole("button", { name: copy.common.save }));
    await waitFor(() => expect(patches).toEqual([{ name: "" }]));
  });
});
