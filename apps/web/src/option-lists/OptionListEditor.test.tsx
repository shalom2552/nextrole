import { defineOptionList, defineSettings, type Option, paletteList } from "@jobtracker/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { UndoProvider } from "../undo/undo";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";
import { OptionListEditor } from "./OptionListEditor";

const workModes = defineOptionList({
  slug: "work-modes",
  title: "Work modes",
  labels: { singular: "Work mode", plural: "Work modes" },
  color: "palette",
  extras: defineSettings({ onSite: { kind: "boolean", label: "On site", description: "Work happens at the office.", default: false } }),
});

const modes: Option[] = [
  { id: testId(10), name: "Remote", position: 0, color: testPalette[0]?.id as string, extras: { onSite: false } },
  { id: testId(11), name: "Office", position: 1, color: testPalette[1]?.id as string, extras: { onSite: true } },
];

beforeEach(() => {
  const api = fakeOptionListsApi([paletteList, workModes], {
    palette: structuredClone(testPalette),
    "work-modes": structuredClone(modes),
  });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("an extra's label shows once, as its column's header, not on every row", async () => {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <OptionListEditor definition={workModes} /> }),
    history: createMemoryHistory(),
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  const card = await screen.findByRole("region", { name: "Work modes" });
  await within(card).findAllByRole("textbox", { name: "Name" });

  expect(within(card).getAllByText("On site")).toHaveLength(1);
});
