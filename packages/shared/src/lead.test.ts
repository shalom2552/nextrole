import { expect, test } from "vitest";
import { copy } from "./copy/index.js";
import { leadLabel, leadMax } from "./lead.js";

test("a lead reads in the longest unit that holds it whole", () => {
  expect([0, 1, 45, 60, 90, 120, 1440, 2160, leadMax].map(leadLabel)).toEqual([
    copy.common.lead.atStart,
    "1 minute before",
    "45 minutes before",
    "1 hour before",
    "90 minutes before",
    "2 hours before",
    "1 day before",
    "36 hours before",
    "365 days before",
  ]);
});
