import { copy } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { PencilIcon, PlusIcon, ShareIcon, StarIcon, Trash2Icon } from "lucide-react";
import { afterEach, expect, test, vi } from "vitest";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Action } from "./Actions";
import { createQueryClient } from "../api/query-client";
import { Page } from "./Page";

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

function renderPage(actions: Action[]) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TooltipProvider>
        <SidebarProvider>
          <Page title="Things" layout="collection" actions={actions}>
            <p>Body</p>
          </Page>
        </SidebarProvider>
      </TooltipProvider>
    </QueryClientProvider>,
  );
  const bar = screen.getByRole("heading", { level: 1, name: "Things" }).closest("header");
  if (!bar) throw new Error("no page bar");
  return bar;
}

const names = (bar: HTMLElement) =>
  within(bar)
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent);

const five = (onClick = () => {}): Action[] => [
  { label: "New thing", icon: PlusIcon, onClick, primary: true },
  { label: copy.common.edit, icon: PencilIcon, onClick },
  { label: "Share", icon: ShareIcon, onClick },
  { label: "Star", icon: StarIcon, onClick },
  { label: copy.common.delete, icon: Trash2Icon, onClick, variant: "destructive" },
];

test("a primary action sits in the bar with its label", () => {
  const onClick = vi.fn();
  const bar = renderPage([{ label: "New thing", icon: PlusIcon, onClick, primary: true }]);

  const button = within(bar).getByRole("button", { name: "New thing" });
  expect(button.textContent).toBe("New thing");
  fireEvent.click(button);
  expect(onClick).toHaveBeenCalledOnce();
  expect(within(bar).queryByRole("button", { name: copy.common.moreActions })).toBeNull();
});

test("below sm a primary action shows its icon only, named by its label", () => {
  window.innerWidth = 500;
  const bar = renderPage([{ label: "New thing", icon: PlusIcon, onClick: () => {}, primary: true }]);

  expect(within(bar).getByRole("button", { name: "New thing" }).textContent).toBe("");
});

test("an action that is not primary is a bordered icon button, even alone", () => {
  const bar = renderPage([{ label: copy.common.delete, icon: Trash2Icon, onClick: () => {}, variant: "destructive" }]);

  const button = within(bar).getByRole("button", { name: copy.common.delete });
  expect(button.textContent).toBe("");
  expect(button.dataset.variant).toBe("destructive");
});

test("several actions: the primary keeps its label, the others are icon buttons", () => {
  const bar = renderPage(five().slice(0, 3));

  expect(within(bar).getByRole("button", { name: "New thing" }).textContent).toBe("New thing");
  expect(within(bar).getByRole("button", { name: copy.common.edit }).textContent).toBe("");
  expect(within(bar).getByRole("button", { name: "Share" }).textContent).toBe("");
  expect(within(bar).queryByRole("button", { name: copy.common.moreActions })).toBeNull();
});

test("past three actions the rest go into the more menu", async () => {
  const onClick = vi.fn();
  const bar = renderPage(five(onClick));

  expect(names(bar)).toEqual([
    "New thing",
    copy.common.edit,
    "Share",
    copy.common.moreActions,
  ]);
  fireEvent.pointerDown(within(bar).getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  const menu = await screen.findByRole("menu");
  expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Star", copy.common.delete]);
  fireEvent.click(within(menu).getByRole("menuitem", { name: copy.common.delete }));
  expect(onClick).toHaveBeenCalledOnce();
});

test("below sm, past two actions the rest go into the more menu", () => {
  window.innerWidth = 500;
  const bar = renderPage(five());

  expect(names(bar)).toEqual([
    "New thing",
    copy.common.edit,
    copy.common.moreActions,
  ]);
  expect(within(bar).getByRole("button", { name: "New thing" }).textContent).toBe("");
});

test("an action marked for the menu sits in the more menu at every width, even alone", async () => {
  const onClick = vi.fn();
  const bar = renderPage([
    { label: "New thing", icon: PlusIcon, onClick: () => {}, primary: true },
    { label: copy.common.delete, icon: Trash2Icon, onClick, variant: "destructive", inMenu: true },
  ]);

  expect(names(bar)).toEqual(["New thing", copy.common.moreActions]);
  fireEvent.pointerDown(within(bar).getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  const menu = await screen.findByRole("menu");
  expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual([copy.common.delete]);
  fireEvent.click(within(menu).getByRole("menuitem", { name: copy.common.delete }));
  expect(onClick).toHaveBeenCalledOnce();
});

test("the menu keeps the actions' order, marked and overflowing alike", async () => {
  const actions = five();
  const bar = renderPage([...actions.slice(0, 4), { ...(actions[4] as Action), inMenu: true }]);

  expect(names(bar)).toEqual(["New thing", copy.common.edit, "Share", copy.common.moreActions]);
  fireEvent.pointerDown(within(bar).getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  const menu = await screen.findByRole("menu");
  expect(within(menu).getAllByRole("menuitem").map((item) => item.textContent)).toEqual(["Star", copy.common.delete]);
});
