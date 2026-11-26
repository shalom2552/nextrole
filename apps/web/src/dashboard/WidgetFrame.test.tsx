import { copy, type Widget } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BoxIcon } from "lucide-react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../api/query-client";
import { testId } from "../option-lists/fake-api";
import { UndoProvider } from "../undo/undo";
import { type FakeDashboardApi, fakeDashboardApi } from "./fake-api";
import { defineWidgetKind, type WidgetKind } from "./kind";
import { WidgetFrame } from "./WidgetFrame";

const sample = defineWidgetKind({
  slug: "sampleBox",
  icon: BoxIcon,
  words: { title: "Sample Box", description: "Rows in a box." },
  span: 1,
  several: true,
  options: {
    rows: { label: "Row Count", choices: [{ value: 3, label: "Three Rows" }, { value: 6, label: "Six Rows" }], default: 3 },
    shade: { label: "Shade", choices: [{ value: "plain", label: "Plain Shade" }, { value: "bold", label: "Bold Shade" }], default: "plain" },
  },
  title: ({ shade }) => (shade === "bold" ? "Bold Box" : "Sample Box"),
  Body: ({ options }) => <p>{`Showing ${options.rows} ${options.shade}`}</p>,
});

const plain = defineWidgetKind({
  slug: "plainBox",
  icon: BoxIcon,
  words: { title: "Plain Box", description: "A link in a box." },
  span: 2,
  several: false,
  options: {},
  Body: () => <a href="/somewhere">Inside Link</a>,
});

const desktopWidth = window.innerWidth;
let api: FakeDashboardApi;

afterEach(() => {
  window.innerWidth = desktopWidth;
  vi.unstubAllGlobals();
});

function renderFrame(kind: WidgetKind, options: Record<string, unknown> = {}, props: { editing?: boolean; controls?: React.ReactNode; width?: number } = {}) {
  window.innerWidth = props.width ?? 1024;
  const widget: Widget = { id: testId(1), kind: kind.slug, span: kind.span, options };
  api = fakeDashboardApi({ preset: "threeEven", widgets: [widget] });
  vi.stubGlobal("fetch", api.fetch);
  const component = () => <WidgetFrame widget={widget} kind={kind} editing={props.editing} controls={props.controls} />;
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

test("a kind with no options has no gear, and one with options always shows it", async () => {
  renderFrame(plain);
  await screen.findByRole("region", { name: plain.words.title });
  expect(screen.queryByRole("button")).toBeNull();

  cleanup();
  renderFrame(sample);
  expect(await gear(sample.words.title)).toBeDefined();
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

test("a title that follows an option names the region, the heading and the gear", async () => {
  renderFrame(sample, { shade: "bold" });

  expect(await screen.findByRole("region", { name: "Bold Box" })).toBeDefined();
  expect(await gear("Bold Box")).toBeDefined();
});

test("while editing, the body is inert and the controls sit in a bar under the header, after the gear", async () => {
  renderFrame(sample, {}, { editing: true, controls: <button type="button">Edit Control</button> });

  expect((await screen.findByText("Showing 3 plain")).closest("[inert]")).not.toBeNull();
  const buttons = within(screen.getByRole("region", { name: sample.words.title })).getAllByRole("button");
  expect(buttons.map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual([copy.dashboard.settings(sample.words.title), "Edit Control"]);
  expect(screen.getByRole("button", { name: "Edit Control" }).closest("[data-slot=widget-edit-bar]")?.closest("[data-slot=card-header]")).toBeNull();
});

test("out of edit mode the body is not inert", async () => {
  renderFrame(plain);

  expect((await screen.findByRole("link", { name: "Inside Link" })).closest("[inert]")).toBeNull();
});

test("on a phone the gear opens a sheet, and a pick there sends the edit", async () => {
  const widget = renderFrame(sample, {}, { width: 400 });
  const sheet = await openMenu(sample.words.title);

  expect(sheet.querySelector("[data-slot=widget-options]")).not.toBeNull();
  fireEvent.click(option(sheet, "Shade", "Bold Shade"));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", body: { options: { id: widget.id, options: { shade: "bold" } } } }]));
});
