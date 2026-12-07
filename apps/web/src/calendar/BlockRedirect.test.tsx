import { blockType, blockValues, copy, emptyEntityValues } from "@nextrole/shared";
import { screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { openAddress, resetPage, setupApplications } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";

afterEach(resetPage);

const outreach = testRecord(90, { ...emptyEntityValues(blockType), name: "Outreach", ...blockValues({ start: "2026-12-08T12:00:00.000Z", end: "2026-12-08T13:00:00.000Z" }) });

const address = () => `${window.location.pathname}${window.location.search}`;

test.each(["/blocks", "/blocks/new"])("%s goes to the Calendar in place of itself", async (path) => {
  setupApplications([], { records: { blocks: [outreach] } });
  await openAddress(path);

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.calendar })).toBeDefined();
  expect(address()).toBe("/calendar");
});

test("a Block's address opens the Calendar on the Block's day with the Block chosen, in place of itself", async () => {
  setupApplications([], { records: { blocks: [outreach] } });
  const entries = window.history.length;
  await openAddress(`/blocks/${outreach.id}`);

  await waitFor(() => expect(address()).toBe(`/calendar?day=2026-12-08&block=${outreach.id}`));
  expect(window.history.length).toBe(entries);
});

test("a missing Block's address opens the Calendar and says the Block doesn't exist", async () => {
  setupApplications([], { records: { blocks: [] } });
  await openAddress(`/blocks/${outreach.id}`);

  expect(await screen.findByText(copy.calendar.blockGone)).toBeDefined();
  expect(address()).toBe("/calendar");
});
