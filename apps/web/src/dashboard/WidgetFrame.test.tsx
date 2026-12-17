import { copy, type Widget, defaultDashboard } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BoxIcon } from "lucide-react";
import type { ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../api/query-client";
import { testId } from "../option-lists/fake-api";
import { UndoProvider } from "../undo/undo";
import { type FakeDashboardApi, fakeDashboardApi, soleCard } from "./fake-api";
import { defineWidgetKind, type WidgetKind } from "./kind";
import { type ShownWidget, shownWidgets } from "./kinds";
import { WidgetFrame } from "./WidgetFrame";

const sample = defineWidgetKind({
  slug: "sampleBox",
  icon: BoxIcon,
  words: { title: "Sample Box", description: "Rows in a box." },
  width: 1,
  several: true,
  rank: 1,
  options: {
    rows: {
      label: "Row Count",
      choices: [
        { value: 3, label: "Three Rows" },
        { value: 6, label: "Six Rows" },
      ],
      default: 3,
    },
    shade: {
      label: "Shade",
      choices: [
        { value: "plain", label: "Plain Shade" },
        { value: "bold", label: "Bold Shade" },
      ],
      default: "plain",
    },
  },
  Body: ({ options }) => <p>{`Showing ${options.rows} ${options.shade}`}</p>,
});

const plain = defineWidgetKind({
  slug: "plainBox",
  icon: BoxIcon,
  words: { title: "Plain Box", description: "A link in a box." },
  width: 2,
  several: false,
  rank: 1,
  options: {},
  Body: () => <a href="/somewhere">Inside Link</a>,
});

const desktopWidth = window.innerWidth;
let api: FakeDashboardApi;

afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.unstubAllGlobals();
});

function renderFrame(kind: WidgetKind, options: Record<string, unknown> = {}, props: { width?: number; editControls?: ReactNode } = {}) {
  window.innerWidth = props.width ?? 1024;
  const widget: Widget = { id: testId(1), kind: kind.slug, width: kind.width, home: "main", stack: 0, options };
  api = fakeDashboardApi({ ...defaultDashboard, widgets: [widget] });
  vi.stubGlobal("fetch", api.fetch);
  const shown = shownWidgets([widget], [kind])[0] as ShownWidget;
  const component = () => <WidgetFrame menu={soleCard} shown={shown} editControls={props.editControls} />;
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return widget;
}

const gear = (title: string) => screen.findByRole("button", { name: copy.dashboard.settings(title) });

async function openMenu(title: string) {
  fireEvent.click(await gear(title));
  return screen.findByRole("dialog", { name: copy.dashboard.settings(title) });
}

const option = (menu: HTMLElement, group: string, name: string) => within(within(menu).getByRole("group", { name: group })).getByRole("option", { name });

test("the frame is a region named by the kind's title, with its icon and body", async () => {
  renderFrame(plain);

  const region = await screen.findByRole("region", { name: plain.words.title });
  expect(within(region).getByRole("heading", { name: plain.words.title })).toBeDefined();
  expect(region.querySelector("svg[aria-hidden]")).not.toBeNull();
  expect(within(region).getByRole("link", { name: "Inside Link" })).toBeDefined();
});

test("a kind with no options still has a gear, holding Remove Widget and no Width on a one-column card", async () => {
  renderFrame(plain);
  const menu = await openMenu(plain.words.title);

  expect(within(menu).getByRole("button", { name: copy.dashboard.edit.removeWidget })).toBeDefined();
  expect(within(menu).queryByRole("group", { name: copy.dashboard.edit.width })).toBeNull();
  expect(within(menu).queryByRole("option", { name: copy.dashboard.edit.hideEmpty })).toBeNull();
});

test("the gear lists each option under its label, with the current choice checked", async () => {
  renderFrame(sample, { rows: 6 });
  const menu = await openMenu(sample.words.title);

  expect(option(menu, "Row Count", "Six Rows").getAttribute("aria-checked")).toBe("true");
  expect(option(menu, "Row Count", "Three Rows").getAttribute("aria-checked")).toBe("false");
  expect(option(menu, "Shade", "Plain Shade").getAttribute("aria-checked")).toBe("true");
});

test("a pick sends one options edit naming only that option", async () => {
  const widget = renderFrame(sample, { rows: 3, other: "kept" });
  const menu = await openMenu(sample.words.title);

  fireEvent.click(option(menu, "Row Count", "Six Rows"));

  await waitFor(() => expect(api.writes).toHaveLength(1));
  expect(api.writes[0]).toEqual({ method: "PATCH", body: { options: { id: widget.id, options: { rows: 6 } } } });
  expect(api.stored?.widgets[0]).toEqual({ ...widget, options: { rows: 6, other: "kept" } });
});

test("picking the choice already saved sends nothing", async () => {
  renderFrame(sample, { rows: 3 });
  const menu = await openMenu(sample.words.title);

  fireEvent.click(option(menu, "Row Count", "Three Rows"));
  await act(async () => {});

  expect(api.writes).toEqual([]);
});

test("picking the default of an option never saved sends nothing", async () => {
  renderFrame(sample, {});
  const menu = await openMenu(sample.words.title);

  fireEvent.click(option(menu, "Row Count", "Three Rows"));
  await act(async () => {});

  expect(api.writes).toEqual([]);
});

test("an unreadable option shows its default in the body and the menu, and is never written back", async () => {
  renderFrame(sample, { rows: "lots", shade: 7 });

  expect(await screen.findByText("Showing 3 plain")).toBeDefined();
  const menu = await openMenu(sample.words.title);
  expect(option(menu, "Row Count", "Three Rows").getAttribute("aria-checked")).toBe("true");
  await act(async () => {});
  expect(api.writes).toEqual([]);
});

test("picking the default over an unreadable value saves it", async () => {
  const widget = renderFrame(sample, { rows: "lots" });
  const menu = await openMenu(sample.words.title);

  fireEvent.click(option(menu, "Row Count", "Three Rows"));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { rows: 3 } } } }]));
});

test("on a phone the gear opens a sheet, and a pick there sends the edit", async () => {
  const widget = renderFrame(sample, {}, { width: 400 });
  const sheet = await openMenu(sample.words.title);

  expect(sheet.querySelector("[data-slot=widget-options]")).not.toBeNull();
  fireEvent.click(option(sheet, "Shade", "Bold Shade"));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { shade: "bold" } } } }]));
});

const noted = defineWidgetKind({
  slug: "notedBox",
  icon: BoxIcon,
  words: { title: "Noted Box", description: "A line it keeps." },
  width: 1,
  several: true,
  rank: 1,
  options: { line: { read: (stored: unknown) => (typeof stored === "string" ? stored : "") } },
  useTint: ({ line }) => (line === "red" ? "#ef4444" : undefined),
  Body: function NotedBody({ widgetId, title, options: { line }, save }) {
    return (
      <>
        <p>{`${widgetId} ${title} holds ${line}`}</p>
        <button type="button" onClick={() => void save({ line: "kept" })}>
          Keep Line
        </button>
      </>
    );
  },
});

test("an option the body edits stays out of the gear, and the body saves it as one options edit", async () => {
  const widget = renderFrame(noted, { line: "first" });

  expect(await screen.findByText(`${widget.id} ${noted.words.title} holds first`)).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: "Keep Line" }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { line: "kept" } } } }]));
});

test("a kind's tint colors the card, and with none the card stays plain", async () => {
  renderFrame(noted, { line: "red" });
  const card = (await screen.findByRole("region", { name: noted.words.title })) as HTMLElement;
  expect(card.dataset.tint).toBe("");
  expect(card.style.getPropertyValue("--option-color")).toBe("#ef4444");

  cleanup();
  renderFrame(noted, { line: "blue" });
  expect((await screen.findByRole("region", { name: noted.words.title })).hasAttribute("data-tint")).toBe(false);
});

const headed = defineWidgetKind({
  ...noted,
  slug: "headedBox",
  Heading: ({ title }) => <input aria-label={`${title} Name`} defaultValue={title} />,
  Menu: ({ title, close, save }) => (
    <button
      type="button"
      onClick={() => {
        close();
        void save({ line: "picked" });
      }}
    >
      {`Pick for ${title}`}
    </button>
  ),
});

test("a kind's own heading takes the title's place, and the region keeps its name", async () => {
  renderFrame(headed, { line: "first" });

  const region = await screen.findByRole("region", { name: noted.words.title });
  expect(within(region).getByRole("textbox", { name: `${noted.words.title} Name` })).toBeDefined();
  expect(within(region).getByRole("heading", { name: noted.words.title })).toBeDefined();
});

test("in Edit mode the header holds the Move grip, the title, its Settings and the edit controls, and the body is inert", async () => {
  renderFrame(headed, { line: "first" }, { editControls: <button type="button">Edit Control</button> });

  const region = await screen.findByRole("region", { name: noted.words.title });
  expect(within(region).queryByRole("textbox")).toBeNull();
  const outsideBody = within(region)
    .getAllByRole("button")
    .filter((button) => !button.closest("[data-slot=widget-body]"));
  expect(outsideBody.map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual([
    copy.dashboard.edit.named.move(noted.words.title),
    copy.dashboard.settings(noted.words.title),
    "Edit Control",
  ]);
  expect(within(region).getByRole("button", { name: "Edit Control" }).closest("[data-slot=widget-header-actions]")?.closest("[data-slot=card-header]")).not.toBeNull();
  expect(region.querySelector("[data-slot=widget-body]")?.hasAttribute("inert")).toBe(true);
});

test("out of Edit mode the body is not inert", async () => {
  renderFrame(plain);

  expect((await screen.findByRole("link", { name: "Inside Link" })).closest("[inert]")).toBeNull();
});

test("a kind's own menu fills the gear and can close it", async () => {
  const widget = renderFrame(headed, { line: "first" });
  const menu = await openMenu(noted.words.title);

  fireEvent.click(within(menu).getByRole("button", { name: `Pick for ${noted.words.title}` }));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { line: "picked" } } } }]));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});
