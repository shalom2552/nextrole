import { expect, test } from "vitest";
import { motionReduced } from "./motion";

test("on and off override the system, system follows it", () => {
  expect(motionReduced("on", false)).toBe(true);
  expect(motionReduced("off", true)).toBe(false);
  expect(motionReduced("system", true)).toBe(true);
  expect(motionReduced("system", false)).toBe(false);
});
