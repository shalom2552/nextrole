import { type FixedList, fixedLists } from "@nextrole/shared";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { FixedListsSection } from "./FixedListsSection";

function renderSection(lists?: readonly FixedList[]) {
  render(<FixedListsSection lists={lists} />);
}

test("each fixed list is a card with its values and why line", () => {
  renderSection();

  expect(screen.getByRole("heading", { name: "Built-in" })).toBeTruthy();
  for (const list of fixedLists) {
    const card = screen.getByRole("region", { name: list.title });
    for (const entry of list.values) expect(within(card).getByText(entry.label)).toBeTruthy();
    expect(within(card).getByText(list.why)).toBeTruthy();
  }
});

test("the lock is decorative, as the section title already says Built-in", () => {
  renderSection();

  expect(screen.queryAllByRole("img")).toEqual([]);
});

test("a newly declared list shows with no other change", () => {
  const targets: FixedList = {
    slug: "target-metrics",
    title: "Target metrics",
    why: "Counted from what you log.",
    values: [
      { value: "messages", label: "Messages" },
      { value: "follow-ups", label: "Follow-ups" },
    ],
  };
  renderSection([...fixedLists, targets]);

  const card = screen.getByRole("region", { name: "Target metrics" });
  expect(within(card).getByText("Follow-ups")).toBeTruthy();
  expect(within(card).getByText("Counted from what you log.")).toBeTruthy();
});
