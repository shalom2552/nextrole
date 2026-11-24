import { copy, type FixedList, fixedLists } from "@nextrole/shared";
import { render, screen, within } from "@testing-library/react";
import { expect, test } from "vitest";
import { FixedListsSection } from "./FixedListsSection";

function renderSection(lists?: readonly FixedList[]) {
  render(<FixedListsSection lists={lists} />);
}

function row(title: string): HTMLElement {
  return screen.getByRole("list", { name: title }).closest("[data-slot=field]") as HTMLElement;
}

test("each fixed list is a row of one card, with its values and why line", () => {
  renderSection();

  expect(screen.getByRole("heading", { name: copy.optionLists.builtIn.title })).toBeTruthy();
  const cards = document.querySelectorAll("[data-slot=card]");
  expect(cards).toHaveLength(1);
  for (const list of fixedLists) {
    const values = screen.getByRole("list", { name: list.title });
    for (const entry of list.values) expect(within(values).getByText(entry.label)).toBeTruthy();
    expect(within(row(list.title)).getByText(list.why)).toBeTruthy();
    expect(cards[0]?.contains(values)).toBe(true);
  }
});

test("the rows carry no group titles of their own, as the section title already names the section", () => {
  renderSection();

  expect(screen.getAllByRole("heading").map((heading) => heading.textContent)).toEqual([copy.optionLists.builtIn.title]);
  expect(screen.queryAllByRole("img")).toEqual([]);
});

test("a row keeps its description at a readable width, so values that do not fit beside it wrap under it, start-aligned", () => {
  renderSection();

  for (const list of fixedLists) {
    const field = row(list.title);
    const content = field.querySelector("[data-slot=field-content]")?.className.split(" ") ?? [];
    const control = field.querySelector("[data-setting-control]")?.className.split(" ") ?? [];
    expect(field.className.split(" ")).toContain("flex-wrap");
    expect(content).toEqual(expect.arrayContaining(["basis-setting-text", "min-w-0"]));
    expect(control).not.toEqual(expect.arrayContaining([expect.stringMatching(/^(grow|flex-1)$/)]));
    expect(control).toContain("max-w-full");
  }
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

  expect(within(screen.getByRole("list", { name: "Target metrics" })).getByText("Follow-ups")).toBeTruthy();
  expect(within(row("Target metrics")).getByText("Counted from what you log.")).toBeTruthy();
});
