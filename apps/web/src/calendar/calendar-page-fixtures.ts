import { applicationType, blockValues, emptyEntityValues, type EntityRecord, type HandGoal, handGoalsPath, optionLists, organizationType, settingDefaults, wallInstant, copy } from "@nextrole/shared";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { type FakeGoalsApi, fakeGoalsApi } from "../goals/fake-api";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

export const zone = browserTimeZone();
export const at = (day: string, hour: number, minute = 0) => wallInstant(day, hour * 60 + minute, zone);
export const outreach = testRecord(80, { name: "Outreach", color: testPalette[2]?.id ?? null, ...blockValues({ start: at("2026-12-07", 9), end: at("2026-12-07", 10) }) });
export const prep = testRecord(81, { name: "Interview Prep", color: null, ...blockValues({ start: at("2026-12-09", 13), end: at("2026-12-09", 14) }) });
export const nextWeek = testRecord(82, { name: "Side Project", color: null, ...blockValues({ start: at("2026-12-15", 10), end: at("2026-12-15", 11) }) });
export const northpeak = testRecord(60, { ...emptyEntityValues(organizationType), name: "Northpeak" });
export const application = testRecord(61, { ...emptyEntityValues(applicationType), organization: northpeak.id, followUp: { at: at("2026-12-08", 0), timed: false, note: null } });

export let settings: Record<string, unknown>;
export let goals: FakeGoalsApi;

export function setup(records: Record<string, EntityRecord[]> = {}, handGoals: HandGoal[] = []) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  settings = Object.assign(lists.settings, settingDefaults);
  const views = fakeViewsApi([], lists.fetch);
  goals = fakeGoalsApi({ goals: handGoals, today: "2026-12-09" });
  serve({
    records: { organizations: [northpeak], applications: [application], blocks: [outreach, prep, nextWeek], ...records },
    fallback: (url, init) => (url.startsWith(handGoalsPath) ? goals.fetch(url, init) : views.fetch(url, init)),
    lists: lists.lists,
  });
}

export function calendarPageHooks() {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 11, 9, 12));
    localStorage.clear();
    setup();
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
    resetPage();
  });
}

export const datedReads = () => api.fetch.mock.calls.filter(([url]) => url.startsWith("/api/dated?")).map(([url]) => Object.fromEntries(new URLSearchParams(url.slice("/api/dated?".length))));

export const blockName = (title: string) => new RegExp(`^${title}, ${copy.terms.block.title.one}, `);
export const address = () => `${window.location.pathname}${window.location.search}`;

export async function openCalendar(path = "/calendar") {
  await openAddress(path);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.calendar });
}

export const onPhone = async (run: () => Promise<void>) => {
  const width = window.innerWidth;
  window.innerWidth = 360;
  try {
    await run();
  } finally {
    window.innerWidth = width;
  }
};
