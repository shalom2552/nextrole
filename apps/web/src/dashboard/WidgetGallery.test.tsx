import { copy, dashboardWidgetLimit, type StoredDashboard, type Widget } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { BoxIcon, SquareIcon } from "lucide-react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { App } from "../App";
import { fakeEntitiesApi } from "../entities/fake-api";
import { answerEmpty } from "../notifications/fake-api";
import { testId } from "../option-lists/fake-api";
import { defineWidgetKind, type WidgetKind, type WidgetQueryOption } from "./kind";
import { widgetKinds } from "./kinds";
import { WidgetGallery } from "./WidgetGallery";

const words = copy.dashboard;
const followUpsDue = words.kinds.followUpsDue;

const single = defineWidgetKind({
  slug: "singleBox",
  icon: BoxIcon,
  words: { title: "Single Box", description: "Only one fits." },
  span: 2,
  several: false,
  options: {},
  Body: () => null,
});

const many = defineWidgetKind({
  slug: "manyBox",
  icon: SquareIcon,
  words: { title: "Many Box", description: "As many as you like." },
  span: 3,
  several: true,
  options: {},
  Body: () => null,
});

const shelves = [
  { key: "top", heading: "Top Shelf", choices: [{ value: "jam", label: "Jam Jar" }] },
  { key: "low", heading: "Low Shelf", choices: [], empty: { label: "Stock the Low Shelf", to: "/stock" } },
];

const item: WidgetQueryOption<string | null> = {
  label: "Item",
  title: "Choose an Item",
  search: "Search Items",
  loadError: "Couldn’t Load Items",
  ask: true,
  useChoices: () => ({ data: shelves, error: null, failureReason: null, isFetching: false, refetch: async () => undefined }),
  read: (stored: unknown) => (typeof stored === "string" ? stored : null),
};

const asking = defineWidgetKind({
  slug: "askingBox",
  icon: BoxIcon,
  words: { title: "Asking Box", description: "Asks what to hold." },
  span: 1,
  several: true,
  options: { item },
  Body: () => null,
});

const placed = (n: number, kind: string): Widget => ({ id: testId(n), kind, span: 1, options: {} });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

function renderGallery(widgets: readonly Widget[], kinds: readonly WidgetKind[] = [single, many]) {
  const onAdd = vi.fn(() => {
    if (screen.queryByRole("dialog")) throw new Error("added while the gallery was open");
  });
  const onOpenChange = vi.fn();
  const component = function OpenGallery() {
    const [open, setOpen] = useState(true);
    return (
      <WidgetGallery
        open={open}
        onOpenChange={(next) => {
          onOpenChange(next);
          setOpen(next);
        }}
        widgets={widgets}
        onAdd={onAdd}
        kinds={kinds}
      />
    );
  };
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
  return { onAdd, onOpenChange };
}

const gallery = () => screen.findByRole("dialog", { name: words.edit.addWidget });
const tile = async (title: string) => within(await gallery()).getByRole("button", { name: title });

test("every kind the registry holds is listed with its icon, title and description", async () => {
  renderGallery([]);

  const dialog = await gallery();
  expect(dialog.querySelectorAll("[data-slot=gallery-kind]")).toHaveLength(2);
  const first = await tile(single.words.title);
  expect(first.querySelector("svg")).not.toBeNull();
  expect(within(first).getByText(single.words.description)).toBeDefined();
  expect(within(await tile(many.words.title)).getByText(many.words.description)).toBeDefined();
});

test("a kind added to the registry shows up with no other change", async () => {
  const extra = defineWidgetKind({ ...many, slug: "extraBox", words: { title: "Extra Box", description: "Came with its file." } });
  renderGallery([], [...widgetKinds, extra]);

  expect(await tile(extra.words.title)).toBeDefined();
  for (const kind of widgetKinds) expect(await tile(kind.words.title)).toBeDefined();
});

test("a pick closes the gallery, then sends one add at the kind's own width", async () => {
  const { onAdd, onOpenChange } = renderGallery([]);

  fireEvent.click(await tile(many.words.title));

  await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
  expect(onAdd).toHaveBeenCalledWith({ kind: many.slug, span: many.span, options: {} });
  expect(onOpenChange).toHaveBeenCalledWith(false);
});

test("a kind that fits once and is already placed is unavailable, with why", async () => {
  const { onAdd } = renderGallery([placed(1, single.slug), placed(2, many.slug)]);

  const taken = await tile(single.words.title);
  expect(taken.getAttribute("aria-disabled")).toBe("true");
  expect(within(taken).getByText(words.gallery.onDashboard)).toBeDefined();
  const described = (taken.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent);
  expect(described).toEqual([words.gallery.onDashboard, single.words.description]);
  fireEvent.click(taken);
  expect(onAdd).not.toHaveBeenCalled();

  const free = await tile(many.words.title);
  expect(free.getAttribute("aria-disabled")).toBeNull();
  expect(within(free).queryByText(words.gallery.onDashboard)).toBeNull();
});

test("a full Dashboard says so and adds nothing", async () => {
  const full = Array.from({ length: dashboardWidgetLimit }, (_, n) => placed(n + 1, many.slug));
  const { onAdd } = renderGallery(full);

  const dialog = await gallery();
  expect(within(dialog).getByText(words.gallery.full(dashboardWidgetLimit))).toBeDefined();
  const free = await tile(many.words.title);
  expect(free.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(free);
  expect(onAdd).not.toHaveBeenCalled();
});

test("a kind that asks pushes its question, adds the answer once the gallery has closed, and Back returns to the kinds", async () => {
  const { onAdd } = renderGallery([], [single, asking]);

  fireEvent.click(await tile(asking.words.title));
  const dialog = await screen.findByRole("dialog", { name: item.title });
  const list = within(dialog).getByRole("listbox", { name: item.title });
  expect([...list.querySelectorAll("[cmdk-group-heading]")].map((heading) => heading.textContent)).toEqual(shelves.map((shelf) => shelf.heading));
  expect(within(list).getByRole("option", { name: "Stock the Low Shelf" })).toBeDefined();
  expect(onAdd).not.toHaveBeenCalled();

  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.back }));
  expect(await tile(single.words.title)).toBeDefined();

  fireEvent.click(await tile(asking.words.title));
  fireEvent.click(within(await screen.findByRole("dialog", { name: item.title })).getByRole("option", { name: "Jam Jar" }));

  await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(1));
  expect(onAdd).toHaveBeenCalledWith({ kind: asking.slug, span: asking.span, options: { item: "jam" } });
});

test("closing the gallery on a kind's question adds nothing", async () => {
  const { onAdd, onOpenChange } = renderGallery([], [asking]);

  fireEvent.click(await tile(asking.words.title));
  const dialog = await screen.findByRole("dialog", { name: item.title });
  fireEvent.keyDown(dialog, { key: "Escape" });
  fireEvent.keyDown(await gallery(), { key: "Escape" });

  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(onAdd).not.toHaveBeenCalled();
});

test("a kind's question keeps the gallery's height, its X closes the gallery, and Escape goes back to the kinds", async () => {
  const { onAdd, onOpenChange } = renderGallery([], [single, asking]);
  const first = await gallery();
  vi.spyOn(first, "getBoundingClientRect").mockReturnValue(DOMRect.fromRect({ width: 600, height: 590 }));

  fireEvent.click(await tile(asking.words.title));
  const step = await screen.findByRole("dialog", { name: item.title });
  expect(step.style.height).toBe("590px");
  fireEvent.keyDown(step, { key: "Escape" });
  expect(await tile(single.words.title)).toBeDefined();
  expect(onOpenChange).not.toHaveBeenCalled();

  fireEvent.click(await tile(asking.words.title));
  fireEvent.click(within(await screen.findByRole("dialog", { name: item.title })).getByRole("button", { name: copy.common.close }));

  await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  expect(onAdd).not.toHaveBeenCalled();
});

async function openDashboard(dashboard: StoredDashboard) {
  const api = fakeEntitiesApi({ records: {}, fallback: answerEmpty, dashboard });
  vi.stubGlobal("fetch", api.fetch);
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
  return api;
}

const cells = () => [...document.querySelectorAll<HTMLElement>("[data-slot=dashboard-widget]")];

test("in edit mode Add Widget opens the gallery, and a pick lands the Widget at the end with focus on it", async () => {
  const api = await openDashboard({ preset: "threeEven", widgets: [placed(1, "quiet")] });
  fireEvent.click(await screen.findByRole("button", { name: words.edit.editDashboard }));
  fireEvent.click(await screen.findByRole("button", { name: words.edit.addWidget }));

  const dialog = await gallery();
  expect(within(dialog).getByText(followUpsDue.description)).toBeDefined();
  fireEvent.click(within(dialog).getByRole("button", { name: followUpsDue.title }));

  await waitFor(() => expect(cells()).toHaveLength(2));
  expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { add: { kind: "followUpsDue", span: 1, options: {} } } }]);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: words.edit.addWidget })).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(cells()[1]));
  expect(cells()[1]?.dataset.widgetId).not.toBe(testId(1));
});

test("an empty Dashboard adds its first Widget from its own button", async () => {
  const api = await openDashboard({ preset: "threeEven", widgets: [] });
  expect(await screen.findByText(words.empty.title)).toBeDefined();

  fireEvent.click(await screen.findByRole("button", { name: words.edit.addWidget }));
  fireEvent.click(await tile(followUpsDue.title));

  await waitFor(() => expect(cells()).toHaveLength(1));
  expect(api.dashboard.writes).toHaveLength(1);
  await waitFor(() => expect(document.activeElement).toBe(cells()[0]));
  expect(screen.queryByText(words.empty.title)).toBeNull();
});
