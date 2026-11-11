import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { fitCount, OverflowList } from "./OverflowList";

test("every item shows when they all fit", () => {
  expect(fitCount({ available: 100, widths: [30, 30, 30], moreWidth: 20, gap: 4 })).toBe(3);
});

test("items that do not fit leave room for the more marker", () => {
  // 30 + 4 + 30 + 4 + 20 = 88 fits; a third item would need 122.
  expect(fitCount({ available: 100, widths: [30, 30, 30, 30], moreWidth: 20, gap: 4 })).toBe(2);
});

test("the first item always shows, truncated, even when nothing fits", () => {
  expect(fitCount({ available: 10, widths: [80, 30], moreWidth: 20, gap: 4 })).toBe(1);
});

test("before layout is known every item shows", () => {
  render(
    <OverflowList
      items={["Employer", "Course", "Recruiter"]}
      getKey={(item) => item}
      renderItem={(item) => <span>{item}</span>}
      renderMore={(hidden) => <span>+{hidden.length}</span>}
    />,
  );

  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Employer", "Course", "Recruiter"]);
});
