import { copy } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { PencilIcon, PlusIcon, ShareIcon, StarIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { SidebarProvider } from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { type Action, type BarAction, type MenuEntry, MoreMenu } from "./Actions";
import { createQueryClient } from "../api/query-client";
import { Page } from "./Page";

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

function renderPage(actions: BarAction[]) {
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

const five = (onClick = () => {}): BarAction[] => [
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

test("below sm a primary action is a filled icon button", () => {
  window.innerWidth = 500;
  const bar = renderPage([{ label: "New thing", icon: PlusIcon, onClick: () => {}, primary: true }]);

  const button = within(bar).getByRole("button", { name: "New thing" });
  expect(button.textContent).toBe("");
  expect(button.dataset.variant).toBe("default");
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

test("past three actions the rest go into the more menu, whose button says it opens a menu and whose surface is that menu, not a dialog", async () => {
  const onClick = vi.fn();
  const bar = renderPage(five(onClick));

  expect(names(bar)).toEqual(["New thing", copy.common.edit, "Share", copy.common.moreActions]);
  expect(within(bar).getByRole("button", { name: copy.common.moreActions }).getAttribute("aria-haspopup")).toBe("menu");
  fireEvent.click(within(bar).getByRole("button", { name: copy.common.moreActions }));
  const menu = await screen.findByRole("menu");
  expect(menu.closest("[role=dialog]")).toBeNull();
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => item.textContent),
  ).toEqual(["Star", copy.common.delete]);
  fireEvent.click(within(menu).getByRole("menuitem", { name: copy.common.delete }));
  expect(onClick).toHaveBeenCalledOnce();
});

test("below sm, past two actions the rest go into the more menu", () => {
  window.innerWidth = 500;
  const bar = renderPage(five());

  expect(names(bar)).toEqual(["New thing", copy.common.edit, copy.common.moreActions]);
});

test("a control sits in the bar as it is drawn, with no label or icon of its own", () => {
  const bar = renderPage([
    { key: "own", control: <button type="button">Own Control</button> },
    { label: copy.common.edit, icon: PencilIcon, onClick: () => {} },
  ]);

  expect(names(bar)).toEqual(["Own Control", copy.common.edit]);
});

test("below sm the primary action and every control stay in the bar, and only the other actions move to the more menu", async () => {
  window.innerWidth = 600;
  const bar = renderPage([
    { label: "Add thing", icon: PlusIcon, onClick: () => {} },
    { label: "Share", icon: ShareIcon, onClick: () => {} },
    { key: "own", control: <button type="button">Own Control</button> },
    { label: "Finish", icon: StarIcon, onClick: () => {}, primary: true },
    { label: copy.common.delete, icon: Trash2Icon, onClick: () => {}, inMenu: true },
  ]);

  expect(names(bar)).toEqual(["Add thing", "Own Control", "Finish", copy.common.moreActions]);
  fireEvent.click(within(bar).getByRole("button", { name: copy.common.moreActions }));
  const menu = await screen.findByRole("menu");
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => item.textContent),
  ).toEqual(["Share", copy.common.delete]);
});

test("an action marked for the menu sits in the more menu at every width, even alone", async () => {
  const onClick = vi.fn();
  const bar = renderPage([
    { label: "New thing", icon: PlusIcon, onClick: () => {}, primary: true },
    { label: copy.common.delete, icon: Trash2Icon, onClick, variant: "destructive", inMenu: true },
  ]);

  expect(names(bar)).toEqual(["New thing", copy.common.moreActions]);
  fireEvent.click(within(bar).getByRole("button", { name: copy.common.moreActions }));
  const menu = await screen.findByRole("menu");
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => item.textContent),
  ).toEqual([copy.common.delete]);
  fireEvent.click(within(menu).getByRole("menuitem", { name: copy.common.delete }));
  expect(onClick).toHaveBeenCalledOnce();
});

test("the menu keeps the actions' order, marked and overflowing alike", async () => {
  const actions = five();
  const bar = renderPage([...actions.slice(0, 4), { ...(actions[4] as Action), inMenu: true }]);

  expect(names(bar)).toEqual(["New thing", copy.common.edit, "Share", copy.common.moreActions]);
  fireEvent.click(within(bar).getByRole("button", { name: copy.common.moreActions }));
  const menu = await screen.findByRole("menu");
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => item.textContent),
  ).toEqual(["Star", copy.common.delete]);
});

function renderMenu(entries: MenuEntry[], label?: string) {
  render(
    <TooltipProvider>
      <MoreMenu actions={entries} label={label} look="ghost" />
      <input aria-label="Elsewhere" />
    </TooltipProvider>,
  );
  const trigger = screen.getByRole("button", { name: label ?? copy.common.moreActions });
  fireEvent.click(trigger);
  return trigger;
}

test("a menu named for its object draws a choice as a radio group under its label, and a choice made calls back with its value", async () => {
  const onChoose = vi.fn();
  renderMenu(
    [
      { label: "Rename", icon: PencilIcon, onClick: () => {} },
      {
        label: "Size",
        choices: [
          { value: "s", label: "Small" },
          { value: "l", label: "Large" },
        ],
        value: "s",
        onChoose,
        separated: true,
      },
      { label: copy.common.delete, icon: Trash2Icon, onClick: () => {}, separated: true },
    ],
    "More Actions for Box",
  );

  const menu = await screen.findByRole("menu");
  const group = within(menu).getByRole("group", { name: "Size" });
  expect(
    within(group)
      .getAllByRole("menuitemradio")
      .map((item) => [item.textContent, item.getAttribute("aria-checked")]),
  ).toEqual([
    ["Small", "true"],
    ["Large", "false"],
  ]);
  expect(within(menu).getAllByRole("separator")).toHaveLength(2);
  fireEvent.click(within(group).getByRole("menuitemradio", { name: "Large" }));
  expect(onChoose).toHaveBeenCalledWith("l");
});

test("an action with a step after the menu closes takes focus where that step puts it, not back to the menu button", async () => {
  const trigger = renderMenu([
    {
      label: "Rename",
      icon: PencilIcon,
      afterClose: () => screen.getByRole("textbox", { name: "Elsewhere" }).focus(),
    },
  ]);

  fireEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Rename" }));

  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: "Elsewhere" }));
  expect(document.activeElement).not.toBe(trigger);
});

function Removable({ step }: { step: () => void }) {
  const [shown, setShown] = useState(true);
  return shown ? <MoreMenu actions={[{ label: "Hide", icon: PencilIcon, onClick: () => setShown(false), afterClose: step }]} look="ghost" /> : null;
}

test("an action's step after the menu closes still runs when choosing it takes the menu off the page", async () => {
  const step = vi.fn();
  render(
    <TooltipProvider>
      <Removable step={step} />
    </TooltipProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: copy.common.moreActions }));

  fireEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Hide" }));

  await waitFor(() => expect(step).toHaveBeenCalledTimes(1));
});

test("a touch that starts on the menu button and moves away, as a scroll does, opens nothing; a tap opens the menu", async () => {
  const trigger = renderMenu([{ label: "Rename", icon: PencilIcon, onClick: () => {} }]);
  fireEvent.keyDown(trigger, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());

  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "touch" });
  fireEvent.pointerMove(trigger, { pointerType: "touch" });
  fireEvent.pointerCancel(trigger, { pointerType: "touch" });
  expect(screen.queryByRole("menu")).toBeNull();

  fireEvent.click(trigger);
  expect(await screen.findByRole("menu")).toBeDefined();
});

test("arrow keys, Home and End move between the menu's rows, disabled rows included, and a disabled row does nothing", async () => {
  const onClick = vi.fn();
  renderMenu([
    { label: "Rename", icon: PencilIcon, onClick },
    { label: "Share", icon: ShareIcon, onClick, disabled: true },
    { label: copy.common.delete, icon: Trash2Icon, onClick, variant: "destructive" },
  ]);
  const menu = await screen.findByRole("menu");
  const [rename, share, remove] = within(menu).getAllByRole("menuitem") as HTMLElement[];
  rename?.focus();

  fireEvent.keyDown(rename as HTMLElement, { key: "ArrowDown" });
  expect(document.activeElement).toBe(share);
  fireEvent.click(share as HTMLElement);
  expect(onClick).not.toHaveBeenCalled();
  expect(share?.getAttribute("aria-disabled")).toBe("true");
  fireEvent.keyDown(share as HTMLElement, { key: "End" });
  expect(document.activeElement).toBe(remove);
  fireEvent.keyDown(remove as HTMLElement, { key: "ArrowDown" });
  expect(document.activeElement).toBe(rename);
  fireEvent.keyDown(rename as HTMLElement, { key: "ArrowUp" });
  expect(document.activeElement).toBe(remove);
});

test("on a phone the menu is a bottom sheet named for its button, shows a short whole title, and has rows a finger tall", async () => {
  window.innerWidth = 500;
  renderMenu([{ label: "Rename", icon: PencilIcon, onClick: () => {} }], "More Actions for Box");

  const sheet = await screen.findByRole("dialog", { name: "More Actions for Box" });
  expect(within(sheet).getByText(copy.common.moreActions).className).not.toContain("sr-only");
  expect(within(sheet).getByText("More Actions for Box").className).toContain("sr-only");
  expect(within(sheet).getByRole("menuitem", { name: "Rename" }).className).toContain("min-h-picker-item-phone");
});
