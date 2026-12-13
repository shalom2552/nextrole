import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test } from "vitest";
import { RowGroup } from "./RowGroup";

test("a titled group is a region named by its heading", () => {
  render(
    <RowGroup title="Stages">
      <p>Row</p>
    </RowGroup>,
  );

  const group = screen.getByRole("region", { name: "Stages" });
  expect(screen.getByRole("heading", { level: 3, name: "Stages" })).toBeDefined();
  expect(group.textContent).toContain("Row");
});

test("an untitled group has no heading", () => {
  render(
    <RowGroup>
      <p>Row</p>
    </RowGroup>,
  );

  expect(screen.queryByRole("heading")).toBeNull();
  expect(screen.getByText("Row")).toBeDefined();
});

test("a control above the card sits in the group, before its rows", () => {
  render(
    <RowGroup control={<input aria-label="Search" />}>
      <p>Row</p>
    </RowGroup>,
  );

  const search = screen.getByRole("textbox", { name: "Search" });
  expect(search.compareDocumentPosition(screen.getByText("Row")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(search.closest("[data-slot=card]")).toBeNull();
});

test("a folding group's heading names the rows it opens while they show", async () => {
  render(
    <RowGroup title="Options" foldCount={1}>
      <p>Row</p>
    </RowGroup>,
  );

  const fold = screen.getByRole("button", { name: /^Options/ });
  expect(document.getElementById(fold.getAttribute("aria-controls") ?? "")?.textContent).toBe("Row");
  fireEvent.click(fold);
  await waitFor(() => expect(fold.getAttribute("aria-controls")).toBeNull(), { timeout: 25000 });
}, 30000);
