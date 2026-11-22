import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { fitCount, OverflowList } from "./OverflowList";

test.each([
  ["every item shows when they all fit", 100, [30, 30, 30], 3],
  ["items that do not fit leave room for the more marker", 100, [30, 30, 30, 30], 2],
  ["the first item always shows, truncated, even when nothing fits", 10, [80, 30], 1],
])("%s", (_case, available, widths, count) => {
  expect(fitCount({ available, widths, moreWidth: 20, gap: 4 })).toBe(count);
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
