import { copy, paletteList } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { fakeOptionListsApi, testPalette } from "./fake-api";
import { PalettePicker } from "./PalettePicker";

let api: ReturnType<typeof fakeOptionListsApi>;
const gray = testPalette[0]?.id as string;
const red = testPalette[1]?.id as string;

beforeEach(() => {
  api = fakeOptionListsApi([paletteList], { palette: structuredClone(testPalette) });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => vi.unstubAllGlobals());

function renderPicker(onChange = vi.fn()) {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <PalettePicker value={gray} label="Color" onChange={onChange} />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: "Color" }));
  return onChange;
}

test("the colors are a radio group: the current one is checked and a pick saves it", async () => {
  const onChange = renderPicker();

  const group = await screen.findByRole("radiogroup", { name: copy.optionLists.colors.pickerLabel });
  expect(within(group).getByRole("radio", { name: "Gray" }).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(within(group).getByRole("radio", { name: "Red" }));

  expect(onChange).toHaveBeenCalledWith(red);
});

test("pressing the current color keeps it", async () => {
  const onChange = renderPicker();

  fireEvent.click(within(await screen.findByRole("radiogroup")).getByRole("radio", { name: "Gray" }));

  expect(onChange).not.toHaveBeenCalled();
});

function paletteAnswers(answer: () => Promise<Response>) {
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url.endsWith("/palette") ? answer() : api.fetch(url, init)));
}

test("while the colors load, it says so", async () => {
  paletteAnswers(() => new Promise(() => {}));
  renderPicker();

  expect(await screen.findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
});

test("colors that failed to load say why, with Retry", async () => {
  paletteAnswers(async () => Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  renderPicker();

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(copy.common.unexpectedError);
  expect(within(alert).getByRole("button", { name: copy.common.retry })).toBeDefined();
});

test("colors that arrive after the picker opened take the focus to the checked color", async () => {
  let answer: (response: Response) => void = () => {};
  paletteAnswers(() => new Promise((resolve) => (answer = resolve)));
  renderPicker();
  const surface = await screen.findByRole("dialog", { name: "Color" });
  surface.focus();

  answer(Response.json(testPalette));

  const gray = await within(await screen.findByRole("radiogroup")).findByRole("radio", { name: "Gray" });
  expect(document.activeElement).toBe(gray);
});
