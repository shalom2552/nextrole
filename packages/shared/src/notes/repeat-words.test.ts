import { describe, expect, test } from "vitest";
import { formatWeekdayOf } from "../copy/format.js";
import { records } from "../copy/records.js";
import { repeatWords } from "./repeat-words.js";

const words = records.notes;
const short = (day: number) => formatWeekdayOf(day, "short");

describe("the words for how a Reminder repeats", () => {
  test("names the chosen days of a weekly one in week order", () => {
    expect(repeatWords("weekly", [0, 1, 5])).toBe(words.repeatsOn([short(0), short(1), short(5)]));
  });

  test("a weekly one on one day or on no chosen day reads weekly", () => {
    expect(repeatWords("weekly", [3])).toBe(words.repeats("weekly"));
    expect(repeatWords("weekly", [])).toBe(words.repeats("weekly"));
  });

  test("a weekly one on all seven days reads daily", () => {
    expect(repeatWords("weekly", [0, 1, 2, 3, 4, 5, 6])).toBe(words.repeats("daily"));
  });

  test("daily and monthly read as before, and never says nothing", () => {
    expect(repeatWords("daily", [])).toBe(words.repeats("daily"));
    expect(repeatWords("monthly", [])).toBe(words.repeats("monthly"));
    expect(repeatWords("never", [])).toBeNull();
  });
});
