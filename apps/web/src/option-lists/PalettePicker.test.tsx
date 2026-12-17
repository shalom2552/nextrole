import { copy, paletteList } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { installLayers } from "../components/history-layers";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { createQueryClient } from "../api/query-client";
import { fakeOptionListsApi, testPalette } from "./fake-api";
import { PalettePicker, PaletteSelect } from "./PalettePicker";

let api: ReturnType<typeof fakeOptionListsApi>;
const gray = testPalette[0]?.id as string;
const red = testPalette[1]?.id as string;

beforeEach(() => {
  api = fakeOptionListsApi([paletteList], { palette: structuredClone(testPalette) });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => vi.unstubAllGlobals());

function renderPicker(onChange = vi.fn()) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => <PalettePicker value={gray} label="Color" onChange={onChange} /> }), history: createMemoryHistory() });
  installLayers(router);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <TooltipProvider>
        <RouterProvider router={router} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  return { onChange, router };
}

async function openPicker(onChange = vi.fn()) {
  const rendered = renderPicker(onChange);
  fireEvent.click(await screen.findByRole("button", { name: "Color" }));
  return rendered;
}

test("the colors are a radio group: the current one is checked and a pick saves it", async () => {
  const { onChange } = await openPicker();

  const group = await screen.findByRole("radiogroup", { name: copy.optionLists.colors.pickerLabel });
  expect(within(group).getByRole("radio", { name: "Gray" }).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(within(group).getByRole("radio", { name: "Red" }));

  expect(onChange).toHaveBeenCalledWith(red);
});

test("pressing the current color keeps it", async () => {
  const { onChange } = await openPicker();

  fireEvent.click(within(await screen.findByRole("radiogroup")).getByRole("radio", { name: "Gray" }));

  expect(onChange).not.toHaveBeenCalled();
});

function paletteAnswers(answer: () => Promise<Response>) {
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url.endsWith("/palette") ? answer() : api.fetch(url, init)));
}

test("while the colors load, it says so", async () => {
  paletteAnswers(() => new Promise(() => {}));
  await openPicker();

  expect(await screen.findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
});

test("colors that failed to load say why, with Retry", async () => {
  paletteAnswers(async () => Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  await openPicker();

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(copy.common.shortReason.wentWrong);
  expect(within(alert).getByRole("button", { name: copy.common.retry })).toBeDefined();
});

test("colors that arrive after the picker opened take the focus to the checked color", async () => {
  let answer: (response: Response) => void = () => {};
  paletteAnswers(() => new Promise((resolve) => (answer = resolve)));
  await openPicker();
  const surface = await screen.findByRole("dialog", { name: copy.optionLists.colors.choose });
  surface.focus();

  answer(Response.json(testPalette));

  const gray = await within(await screen.findByRole("radiogroup")).findByRole("radio", { name: "Gray" });
  expect(document.activeElement).toBe(gray);
});

test("an option's color offers no No Color: an option always has one", async () => {
  await openPicker();

  const group = await screen.findByRole("radiogroup");
  expect(within(group).queryByRole("radio", { name: copy.optionLists.colors.none })).toBeNull();
});

test("on a phone an option's color opens a sheet, and Back closes it", async () => {
  const width = window.innerWidth;
  window.innerWidth = 500;
  try {
    const { router } = await openPicker();

    const sheet = await screen.findByRole("dialog", { name: copy.optionLists.colors.choose });
    expect(sheet.getAttribute("data-slot")).toBe("drawer-content");
    await waitFor(() => expect(router.history.location.state.__TSR_index).toBe(1));
    act(() => router.history.go(-1));
    await waitFor(() => expect(sheet.getAttribute("data-state")).toBe("closed"));
  } finally {
    window.innerWidth = width;
  }
});

test("on a phone inside a dialog, Color pushes onto the dialog stack instead of opening a popover", async () => {
  const width = window.innerWidth;
  window.innerWidth = 500;
  try {
    const onChange = vi.fn();
    const router = createRouter({
      routeTree: createRootRoute({
        component: () => (
          <ResponsiveDialog open onOpenChange={() => {}} title="Stage">
            <PaletteSelect label="Color" value={gray} withNone={false} onChange={onChange} />
          </ResponsiveDialog>
        ),
      }),
      history: createMemoryHistory(),
    });
    installLayers(router);
    render(
      <QueryClientProvider client={createQueryClient()}>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </QueryClientProvider>,
    );

    const sheet = await screen.findByRole("dialog", { name: "Stage" });
    fireEvent.click(within(sheet).getByRole("combobox", { name: "Color" }));

    const group = await within(sheet).findByRole("radiogroup", { name: copy.optionLists.colors.pickerLabel });
    expect(document.querySelector("[data-slot=popover-content]")).toBeNull();
    fireEvent.click(within(group).getByRole("radio", { name: "Red" }));
    expect(onChange).toHaveBeenCalledWith(red);
  } finally {
    window.innerWidth = width;
  }
});
