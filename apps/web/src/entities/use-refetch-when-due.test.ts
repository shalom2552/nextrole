import { contactType, dayMs, emptyEntityValues, type EntityRecord } from "@nextrole/shared";
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { testRecord } from "./fake-api";
import { useRefetchWhenDue } from "./use-refetch-when-due";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date", "setTimeout", "clearTimeout"] });
  vi.setSystemTime(new Date("2026-11-23T12:00:00.000Z"));
});

afterEach(() => {
  vi.useRealTimers();
});

const dueIn = (ms: number): EntityRecord[] => [
  testRecord(1, { ...emptyEntityValues(contactType), name: "Lena Hartmann", followUp: { at: new Date(Date.now() + ms).toISOString(), timed: true, note: null } }),
];

test("a Follow-Up coming due reads the records again just after, and once more a minute on for a server whose clock runs behind", () => {
  const refetch = vi.fn();
  renderHook(() => useRefetchWhenDue(dueIn(10_000), refetch));

  vi.advanceTimersByTime(10_999);
  expect(refetch).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(refetch).toHaveBeenCalledTimes(1);

  vi.advanceTimersByTime(60_000);
  expect(refetch).toHaveBeenCalledTimes(2);
});

test("a Follow-Up further ahead than a timer can wait reads again at the longest wait, not at once", () => {
  const refetch = vi.fn();
  const records = dueIn(30 * dayMs);
  renderHook(() => useRefetchWhenDue(records, refetch));

  vi.advanceTimersByTime(1000);
  expect(refetch).not.toHaveBeenCalled();
  vi.advanceTimersByTime(2_147_483_647);
  expect(refetch).toHaveBeenCalledTimes(1);
});
