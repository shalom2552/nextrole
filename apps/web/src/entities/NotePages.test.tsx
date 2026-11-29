import { copy, optionLists } from "@nextrole/shared";
import { fireEvent, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test } from "vitest";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { openAddress, panelBeside, resetPage, resetPanelBeside, serve } from "./entity-pages-fixtures";

const words = copy.records.notes;

function pickDay() {
  const day = screen.getByLabelText(words.reminder);
  fireEvent.focus(day);
  fireEvent.change(day, { target: { value: "2026-12-03" } });
  fireEvent.blur(day);
}

beforeEach(() => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  serve({ records: { contacts: [], organizations: [], applications: [], interactions: [], notes: [] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
});

afterEach(() => {
  resetPanelBeside();
  resetPage();
});

test("with Details beside the page, New Note keeps Details in place before it has a date, so dating it moves nothing; Repeat and State show once dated", async () => {
  panelBeside();
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });

  const details = screen.getByRole("region", { name: copy.records.page.detailsTitle });
  expect(within(details).queryByRole("radiogroup", { name: words.repeat })).toBeNull();
  expect(within(details).queryByRole("radiogroup", { name: words.state })).toBeNull();

  pickDay();

  expect(screen.getByRole("region", { name: copy.records.page.detailsTitle })).toBe(details);
  expect(within(details).getByRole("radiogroup", { name: words.repeat })).toBeDefined();
  expect(within(details).getByRole("radiogroup", { name: words.state })).toBeDefined();
});

test("State hides while a Reminder repeats", async () => {
  panelBeside();
  await openAddress("/notes/new");
  await screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.note) });
  pickDay();

  fireEvent.click(screen.getByRole("radio", { name: copy.optionLists.fixed.repeats.weekly }));
  expect(screen.queryByRole("radiogroup", { name: words.state })).toBeNull();
});
