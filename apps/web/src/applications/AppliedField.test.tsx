import { copy, dayMs, dayOf, readDate, type StageHistoryEntry } from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, applied, backend, elsewhere, openAddress, pickOption, rejected, resetPage, setupApplications, wishlist } from "../entities/entity-pages-fixtures";
import { testId } from "../option-lists/fake-api";

const label = copy.terms.applied.title;
const entry = (n: number, stageId: string, enteredAt: string): StageHistoryEntry => ({ id: testId(n), stageId, enteredAt });
const listed = entry(40, wishlist.id, "2026-11-01T10:00:00.000Z");
const sent = entry(41, applied.id, "2026-11-05T15:30:00.000Z");
const turnedDown = entry(42, rejected.id, "2026-11-10T09:00:00.000Z");

beforeEach(() => {
  vi.stubEnv("TZ", "UTC");
  setupApplications([backend, elsewhere], { stageHistory: { [backend.id]: structuredClone([sent, listed]) } });
});

afterEach(() => {
  vi.unstubAllEnvs();
  resetPage();
});

const box = () => screen.getByLabelText(label) as HTMLInputElement;
const historyRegion = () => screen.getByRole("region", { name: copy.terms.stageHistory.title });
const historyWrites = () => api.writes.filter((write) => write.url.includes("/stage-history"));

async function openBackend(day = "2026-11-05") {
  await openAddress(`/applications/${backend.id}`);
  await waitFor(() => expect(box().value).toBe(day));
}

const toasts = () => within(screen.getByRole("region", { name: new RegExp(copy.app.undo.region, "i") })).queryAllByRole("listitem");

function pick(day: string) {
  fireEvent.focus(box());
  fireEvent.change(box(), { target: { value: day } });
  fireEvent.blur(box());
}

test("Applied is a day box on the record, showing the day of the Stage history entry it is read from", async () => {
  await openBackend();

  expect(box().getAttribute("type")).toBe("date");
  expect(box().closest("[data-slot=record-property]")?.textContent).toContain(readDate("2026-11-05", dayOf(new Date())));
});

test("picking a day moves that entry to it, keeping its time of day, and Stage history follows with no reload", async () => {
  await openBackend();
  await within(historyRegion()).findByText(readDate(sent.enteredAt, dayOf(new Date())));

  pick("2026-11-03");

  await waitFor(() =>
    expect(historyWrites()).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}/stage-history/${sent.id}`, body: { enteredAt: "2026-11-03T15:30:00.000Z" } }]),
  );
  await within(historyRegion()).findByText(readDate("2026-11-03T15:30:00.000Z", dayOf(new Date())));
  expect(box().value).toBe("2026-11-03");
  expect(toasts()).toEqual([]);
});

test("a day before the entry ahead of it is refused at the field, naming that entry, and nothing is sent", async () => {
  await openBackend();

  pick("2026-10-30");

  const error = await screen.findByText(copy.records.applied.afterError(label, wishlist.name));
  expect(box().getAttribute("aria-invalid")).toBe("true");
  expect(box().getAttribute("aria-describedby")).toBe(error.id);
  expect(historyWrites()).toEqual([]);
});

test("a day after the entry behind it is refused, naming that entry", async () => {
  setupApplications([backend], { stageHistory: { [backend.id]: structuredClone([turnedDown, sent, listed]) } });
  await openAddress(`/applications/${backend.id}`);
  await waitFor(() => expect(box().value).toBe("2026-11-05"));

  pick("2026-11-12");

  expect(await screen.findByText(copy.records.applied.beforeError(label, rejected.name))).toBeDefined();
  expect(historyWrites()).toEqual([]);
});

test("while the Application is in an open Stage, Applied has no box, reads as not applied yet and says why, and its label points at nothing", async () => {
  await openAddress(`/applications/${elsewhere.id}`);

  const row = (await screen.findByText(copy.records.applied.none)).closest("[data-slot=record-property]") as HTMLElement;
  expect(within(row).getByText(label).getAttribute("for")).toBeNull();
  expect(within(row).getByText(copy.records.applied.openHint)).toBeDefined();
  expect(screen.queryByLabelText(label)).toBeNull();
});

test("a day after today is refused at the field, and the calendar offers none", async () => {
  await openBackend();
  expect(box().getAttribute("max")).toBe(dayOf(new Date()));

  pick(dayOf(new Date(Date.now() + 2 * dayMs)));

  const error = await screen.findByText(copy.records.stageHistory.futureError(label));
  expect(box().getAttribute("aria-describedby")).toBe(error.id);
  expect(historyWrites()).toEqual([]);
});

test("a day that is the day of the entry ahead of it puts the entry just after that one", async () => {
  const evening = entry(43, wishlist.id, "2026-11-01T18:00:00.000Z");
  setupApplications([backend], { stageHistory: { [backend.id]: structuredClone([sent, evening]) } });
  await openBackend();

  pick("2026-11-01");

  await waitFor(() =>
    expect(historyWrites()).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}/stage-history/${sent.id}`, body: { enteredAt: "2026-11-01T18:00:00.001Z" } }]),
  );
  await waitFor(() => expect(box().value).toBe("2026-11-01"));
});

test("away from UTC the box shows the local day, and a pick keeps the local time of day", async () => {
  vi.stubEnv("TZ", "Asia/Tokyo");
  const late = entry(44, applied.id, "2026-11-05T20:00:00.000Z");
  setupApplications([backend], { stageHistory: { [backend.id]: structuredClone([late, listed]) } });
  await openBackend("2026-11-06");

  pick("2026-11-04");

  await waitFor(() =>
    expect(historyWrites()).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}/stage-history/${late.id}`, body: { enteredAt: "2026-11-03T20:00:00.000Z" } }]),
  );
});

test("when Stage history can't load, Applied shows the day with the load error and Retry, and Retry brings the box", async () => {
  const served = globalThis.fetch;
  let failing = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    failing && url.endsWith("/stage-history") && (init?.method ?? "GET") === "GET" ? Response.json({ message: "Down." }, { status: 500 }) : served(url, init),
  );
  await openAddress(`/applications/${backend.id}`);

  const inDetails = () => screen.queryAllByRole("alert").find((one) => one.closest("[data-slot=record-property]")?.textContent?.includes(label));
  await waitFor(() => expect(inDetails()).toBeDefined());
  const alert = inDetails() as HTMLElement;
  failing = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  await waitFor(() => expect(box().value).toBe("2026-11-05"));
});

test("moving the Stage out of an open one fills Applied, and moving it back empties it, with no reload", async () => {
  await openAddress(`/applications/${elsewhere.id}`);
  await screen.findByText(copy.records.applied.none);

  await pickOption(copy.terms.stage.title.one, applied.name);
  await waitFor(() => expect(screen.getByLabelText(label)).toBeDefined());

  await pickOption(copy.terms.stage.title.one, wishlist.name);
  await screen.findByText(copy.records.applied.none);
});
