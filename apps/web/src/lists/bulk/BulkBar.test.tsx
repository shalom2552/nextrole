import { bulkLimit, copy, organizationType, resolveEntityType } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StarIcon } from "lucide-react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { testRecord } from "../../entities/fake-api";
import { BulkBar, BulkButton } from "./BulkBar";
import type { BulkAction } from "./registry";

const type = resolveEntityType(organizationType, []);
const records = [testRecord(1, { name: "Acme" }), testRecord(2, { name: "Brightwave" })];

const star = vi.fn();

const fakeAction: BulkAction = {
  key: "star",
  Control: ({ records, done }) => (
    <BulkButton
      label="Star"
      icon={StarIcon}
      onClick={() => {
        star(records.map((record) => record.id));
        done();
      }}
    />
  ),
};

const desktopWidth = window.innerWidth;

afterEach(() => {
  star.mockClear();
  window.innerWidth = desktopWidth;
});

function Harness({ initial = records, total = records.length }: { initial?: typeof records; total?: number }) {
  const [picked, setPicked] = useState(initial);
  return (
    <TooltipProvider>
      <button type="button" data-select="all">
        {copy.lists.bulk.selectAll}
      </button>
      <BulkBar
        type={type}
        records={picked}
        total={total}
        selection={{
          all: picked.length === records.length || (picked.length > 0 && "some"),
          setAll: (on) => setPicked(on ? records : []),
          clear: () => setPicked([]),
        }}
        actions={[fakeAction]}
      />
    </TooltipProvider>
  );
}

test("nothing picked shows no bar", () => {
  render(<Harness initial={[]} />);

  expect(screen.queryByRole("toolbar")).toBeNull();
});

test("the count is read out as it changes, and each action of the type shows with the picked records", () => {
  render(<Harness />);

  expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(2) })).toBeDefined();
  expect(screen.getByRole("status").textContent).toBe(copy.lists.bulk.selected(2));
  fireEvent.click(screen.getByRole("button", { name: "Star" }));

  expect(star).toHaveBeenCalledWith(records.map((record) => record.id));
  expect(screen.getByRole("status").textContent).toBe("");
});

test("Clear selection clears, and focus goes to Select all rather than falling to the page", async () => {
  render(<Harness />);

  const clear = screen.getByRole("button", { name: copy.lists.bulk.clearSelection });
  clear.focus();
  fireEvent.click(clear);

  expect(screen.queryByRole("toolbar")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: copy.lists.bulk.selectAll })));
});

test("Escape clears, unless something else took it", () => {
  render(<Harness />);

  const taken = (event: KeyboardEvent) => event.preventDefault();
  window.addEventListener("keydown", taken, { capture: true, once: true });
  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(screen.getByRole("toolbar")).toBeDefined();

  fireEvent.keyDown(document.body, { key: "Escape" });
  expect(screen.queryByRole("toolbar")).toBeNull();
});

test("on a phone the bar holds Select all", () => {
  window.innerWidth = 400;
  render(<Harness initial={records.slice(0, 1)} />);

  const all = screen.getByRole("checkbox", { name: copy.lists.bulk.selectAll });
  expect(all.getAttribute("aria-checked")).toBe("mixed");
  fireEvent.click(all);
  expect(screen.getByRole("status").textContent).toBe(copy.lists.bulk.selected(2));
});

test("past the most one action takes, the actions are off and the bar says why", () => {
  const many = Array.from({ length: bulkLimit + 1 }, (_, index) => testRecord(index + 1, { name: `Org ${index + 1}` }));
  render(<Harness initial={many} total={many.length} />);

  expect(screen.getByRole("button", { name: "Star" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("toolbar").textContent).toContain(String(bulkLimit));
  expect(screen.getByRole("button", { name: copy.lists.bulk.clearSelection }).hasAttribute("disabled")).toBe(false);
});

test("with the most one action takes picked on a longer list, the actions stay on and the bar says how many there are", () => {
  const most = Array.from({ length: bulkLimit }, (_, index) => testRecord(index + 1, { name: `Org ${index + 1}` }));
  render(<Harness initial={most} total={bulkLimit + 100} />);

  expect(screen.getByRole("button", { name: "Star" }).hasAttribute("disabled")).toBe(false);
  expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selectedOf(bulkLimit, bulkLimit + 100) })).toBeDefined();
  expect(screen.getByText(copy.lists.bulk.atMost(bulkLimit))).toBeDefined();
});

test("a busy action ignores presses and says it is busy", () => {
  const press = vi.fn();
  render(<BulkButton label={copy.common.delete} icon={StarIcon} busy onClick={press} />);

  const button = screen.getByRole("button", { name: copy.common.delete });
  fireEvent.click(button);
  expect(press).not.toHaveBeenCalled();
  expect(button.getAttribute("aria-disabled")).toBe("true");
});
