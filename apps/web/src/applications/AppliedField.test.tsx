import { copy, type StageHistoryEntry } from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { api, applied, backend, elsewhere, openAddress, pickOption, rejected, resetPage, setupApplications, wishlist } from "../entities/entity-pages-fixtures";
import { testId } from "../option-lists/fake-api";

const label = copy.terms.applied.title;
const entry = (n: number, stageId: string, enteredAt: string): StageHistoryEntry => ({ id: testId(n), stageId, enteredAt });
const listed = entry(40, wishlist.id, "2026-11-01T10:00:00.000Z");
const sent = entry(41, applied.id, "2026-11-05T15:30:00.000Z");
const turnedDown = entry(42, rejected.id, "2026-11-10T09:00:00.000Z");

const zone = process.env.TZ;

beforeEach(() => {
  process.env.TZ = "UTC";
  setupApplications([backend, elsewhere], { stageHistory: { [backend.id]: structuredClone([sent, listed]) } });
});

afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
  resetPage();
});

const box = () => screen.getByLabelText(label) as HTMLInputElement;
const historyRegion = () => screen.getByRole("region", { name: copy.terms.stageHistory.title });
const historyWrites = () => api.writes.filter((write) => write.url.includes("/stage-history"));

async function openBackend() {
  await openAddress(`/applications/${backend.id}`);
  await waitFor(() => expect(box().value).toBe("2026-11-05"));
}

function pick(day: string) {
  fireEvent.focus(box());
  fireEvent.change(box(), { target: { value: day } });
  fireEvent.blur(box());
}

test("Applied is a day box on the record, showing the day of the Stage history entry it is read from", async () => {
  await openBackend();

  expect(box().getAttribute("type")).toBe("date");
  expect(box().closest("[data-slot=record-property]")?.textContent).toContain("Nov 5, 2026");
});

test("picking a day moves that entry to it, keeping its time of day, and Stage history follows with no reload", async () => {
  await openBackend();
  await within(historyRegion()).findByText("Nov 5, 2026");

  pick("2026-11-03");

  await waitFor(() => expect(historyWrites()).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}/stage-history/${sent.id}`, body: { enteredAt: "2026-11-03T15:30:00.000Z" } }]));
  await within(historyRegion()).findByText("Nov 3, 2026");
  expect(box().value).toBe("2026-11-03");
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("a day before the entry ahead of it is refused at the field, naming that entry, and nothing is sent", async () => {
  await openBackend();

  pick("2026-10-30");

  const error = await screen.findByText(copy.records.applied.afterError(label, wishlist.name, "Nov 1, 2026"));
  expect(box().getAttribute("aria-invalid")).toBe("true");
  expect(box().getAttribute("aria-describedby")).toBe(error.id);
  expect(historyWrites()).toEqual([]);
});

test("a day after the entry behind it is refused, naming that entry", async () => {
  setupApplications([backend], { stageHistory: { [backend.id]: structuredClone([turnedDown, sent, listed]) } });
  await openAddress(`/applications/${backend.id}`);
  await waitFor(() => expect(box().value).toBe("2026-11-05"));

  pick("2026-11-12");

  expect(await screen.findByText(copy.records.applied.beforeError(label, rejected.name, "Nov 10, 2026"))).toBeDefined();
  expect(historyWrites()).toEqual([]);
});

test("while the Application is in an open Stage, Applied has no box, reads as not applied yet and says why", async () => {
  await openAddress(`/applications/${elsewhere.id}`);

  const row = (await screen.findByText(copy.records.applied.none)).closest("[data-slot=record-property]") as HTMLElement;
  expect(row.textContent).toContain(label);
  expect(within(row).getByText(copy.records.applied.openHint)).toBeDefined();
  expect(screen.queryByLabelText(label)).toBeNull();
});

test("moving the Stage out of an open one fills Applied, and moving it back empties it, with no reload", async () => {
  await openAddress(`/applications/${elsewhere.id}`);
  await screen.findByText(copy.records.applied.none);

  await pickOption(copy.terms.stage.title.one, applied.name);
  await waitFor(() => expect(screen.getByLabelText(label)).toBeDefined());

  await pickOption(copy.terms.stage.title.one, wishlist.name);
  await screen.findByText(copy.records.applied.none);
});
