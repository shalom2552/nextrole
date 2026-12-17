import { bulkLimit, copy, organizationType, resolveEntityType } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BellIcon, StarIcon } from "lucide-react";
import { useState } from "react";
import { afterEach, expect, onTestFinished, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { testRecord } from "../../entities/fake-api";
import { WithQueries } from "../../test-queries";
import { archiveAction, restoreAction } from "./ArchiveAction";
import { BulkBar, BulkButton, useBulkStart } from "./BulkBar";
import type { BulkAction } from "./registry";

const type = resolveEntityType(organizationType, []);
const records = [testRecord(1, { name: "Acme" }), testRecord(2, { name: "Brightwave" })];

const star = vi.fn();

const fakeAction: BulkAction = {
  key: "star",
  label: "Star",
  icon: StarIcon,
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

const ping = vi.fn();

const pingAction: BulkAction = {
  key: "ping",
  label: "Ping",
  icon: BellIcon,
  Control: function Ping({ records, launch }) {
    const start = () => ping(records.map((record) => record.id));
    useBulkStart(launch, start);
    return !launch && <BulkButton label="Ping" icon={BellIcon} onClick={start} />;
  },
};

const desktopWidth = window.innerWidth;

afterEach(() => {
  star.mockClear();
  ping.mockClear();
  vi.restoreAllMocks();
  window.innerWidth = desktopWidth;
});

function Harness({ initial = records, total = records.length, actions = [fakeAction] }: { initial?: typeof records; total?: number; actions?: BulkAction[] }) {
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
          active: picked.length > 0,
          toggleAll: () => setPicked((current) => (current.length === records.length ? [] : records)),
          clear: () => setPicked([]),
        }}
        actions={actions}
      />
    </TooltipProvider>
  );
}

test("on a phone the first action stays in the bar and the rest go under More Actions", async () => {
  window.innerWidth = 400;
  render(<Harness actions={[fakeAction, pingAction]} />);

  const bar = screen.getByRole("toolbar");
  expect(within(bar).getByRole("button", { name: "Star" })).toBeDefined();
  expect(within(bar).queryByRole("button", { name: "Ping" })).toBeNull();
  fireEvent.click(within(bar).getByRole("button", { name: copy.common.moreActions }));
  fireEvent.click(await screen.findByRole("menuitem", { name: "Ping" }));
  await waitFor(() => expect(document.querySelector("[role=dialog][data-state=closed]")).not.toBeNull());
  const sheet = document.querySelector("[role=dialog][data-state=closed]") as HTMLElement;
  act(() => {
    sheet.dispatchEvent(Object.assign(new Event("animationend", { bubbles: true }), { animationName: getComputedStyle(sheet).animationName }));
  });

  await waitFor(() => expect(ping).toHaveBeenCalledWith(records.map((record) => record.id)));
});

test("on a desktop every action shows in the bar", () => {
  render(<Harness actions={[fakeAction, pingAction]} />);

  const bar = screen.getByRole("toolbar");
  expect(within(bar).getByRole("button", { name: "Ping" })).toBeDefined();
  expect(within(bar).queryByRole("button", { name: copy.common.moreActions })).toBeNull();
});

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

test("while the bar leaves it keeps its count, takes no clicks or focus, and is gone after its animation", async () => {
  Element.prototype.getAnimations = () => [{} as Animation];
  onTestFinished(() => {
    delete (Element.prototype as Partial<Element>).getAnimations;
  });
  render(<Harness />);

  const clear = screen.getByRole("button", { name: copy.lists.bulk.clearSelection });
  clear.focus();
  fireEvent.click(clear);

  const bar = document.querySelector("[data-bottom-bar]") as HTMLElement;
  expect(bar.dataset.state).toBe("closed");
  expect(bar.hasAttribute("inert")).toBe(true);
  expect(bar.textContent).toContain(copy.lists.bulk.selected(2));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: copy.lists.bulk.selectAll })));
  act(() => {
    bar.dispatchEvent(new Event("webkitAnimationEnd", { bubbles: true }));
  });
  expect(document.querySelector("[data-bottom-bar]")).toBeNull();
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

test("with the most one action takes picked on a longer list, the bar says how many there are", () => {
  const most = Array.from({ length: bulkLimit }, (_, index) => testRecord(index + 1, { name: `Org ${index + 1}` }));
  render(<Harness initial={most} total={bulkLimit + 100} />);

  expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(copy.lists.bulk.of(bulkLimit, bulkLimit + 100)) })).toBeDefined();
  expect(screen.getByRole("button", { name: "Star" }).hasAttribute("disabled")).toBe(false);
});

test("a busy action ignores presses and says it is busy", () => {
  const press = vi.fn();
  render(<BulkButton label={copy.common.delete} icon={StarIcon} busy onClick={press} />);

  const button = screen.getByRole("button", { name: copy.common.delete });
  fireEvent.click(button);
  expect(press).not.toHaveBeenCalled();
  expect(button.getAttribute("aria-disabled")).toBe("true");
});

test("Archive is offered while a selected record is live, and Restore while one is archived", () => {
  const archived = { ...testRecord(3, { name: "Cobalt" }), archivedAt: "2026-11-20T09:00:00.000Z" };
  const offered = (initial: typeof records) => {
    const { unmount } = render(<Harness initial={initial} actions={[archiveAction, restoreAction]} />, { wrapper: WithQueries });
    const bar = screen.getByRole("toolbar");
    const names = [copy.lists.bulk.archive, copy.lists.bulk.restore].filter((name) => within(bar).queryByRole("button", { name }) !== null);
    unmount();
    return names;
  };

  expect(offered(records)).toEqual([copy.lists.bulk.archive]);
  expect(offered([archived])).toEqual([copy.lists.bulk.restore]);
  expect(offered([records[0] as (typeof records)[number], archived])).toEqual([copy.lists.bulk.archive, copy.lists.bulk.restore]);
});
