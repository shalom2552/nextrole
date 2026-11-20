import { copy, type Option, organizationKindsList, paletteList } from "@nextrole/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "../../api/query-client";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fakeOptionListsApi, testId, testPalette } from "../../option-lists/fake-api";
import { CheckboxCell, OptionCell, RelationCell, SalaryCell } from "./cells";

const kind: Option = { id: testId(10), name: "Employer", position: 0, color: testPalette[0]?.id as string, extras: {} };
const field = { key: "kind", label: "Kind", kind: "singleOption", list: "organization-kinds" } as const;
const listSpy = vi.hoisted(() => ({ colored: false }));

vi.mock("../../option-lists/colors", async (original) => {
  const colors = await original<typeof import("../../option-lists/colors")>();
  return { ...colors, isColored: () => listSpy.colored, useOptionHex: () => () => (listSpy.colored ? "#3b82f6" : undefined) };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function renderCell(colored: boolean, plain?: boolean) {
  const api = fakeOptionListsApi([paletteList, organizationKindsList], { palette: structuredClone(testPalette), "organization-kinds": [kind] });
  listSpy.colored = colored;
  vi.stubGlobal("fetch", api.fetch);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TooltipProvider>
        <OptionCell field={field} value={kind.id} plain={plain} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
}

test("an option of a list with its color off shows as plain text", async () => {
  renderCell(false);
  expect((await screen.findByText("Employer")).className).not.toContain("bg-option-tint");
});

test("an option of a colored list shows as its color's dot and its name, not a filled badge", async () => {
  renderCell(true);
  const name = await screen.findByText("Employer");
  await waitFor(() => expect(name.closest("[data-slot=color-option]")?.querySelector("[data-slot=color-dot]")).not.toBeNull());
  expect(document.querySelector(".bg-option-tint")).toBeNull();
});

test("a colored list in plain mode shows text", async () => {
  renderCell(true, true);
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.getByText("Employer").className).not.toContain("bg-option-tint");
});

test("a checked checkbox reads as its field's name to a screen reader", () => {
  render(<CheckboxCell field={{ key: "remote", label: "Remote", kind: "checkbox" }} value />);

  expect(screen.getByRole("img", { name: "Remote" })).toBeDefined();
});

function renderCellWith(fetch: (url: string, init?: RequestInit) => Promise<Response>) {
  listSpy.colored = false;
  vi.stubGlobal("fetch", fetch);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <OptionCell field={field} value={kind.id} />
    </QueryClientProvider>,
  );
}

test("a set option whose list is still loading shows as loading, not as an empty cell", () => {
  renderCellWith(() => new Promise(() => {}));
  expect(document.querySelector("[aria-busy=true]")).not.toBeNull();
});

test("a set option whose list failed to load says so, not an empty cell", async () => {
  renderCellWith(async () => Response.json({ message: "Down." }, { status: 500 }));
  await waitFor(() => expect(document.querySelector("[aria-busy=true]")).toBeNull());
  expect(document.body.textContent).not.toBe("");
});

const salary = { key: "salary", label: "Salary", kind: "salary" } as const;

test("a salary shows its amount and its period", () => {
  render(<SalaryCell field={salary} value={{ amount: 85000, period: "year" }} />);

  expect(document.body.textContent).toMatch(new RegExp(`85,000.*${copy.optionLists.fixed.salaryPeriods.year.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i"));
});

test("an empty salary shows nothing", () => {
  render(<SalaryCell field={salary} value={null} />);

  expect(document.body.textContent).toBe("");
});

test("a relation cell names each record by its one-line name, so two Applications at one Organization tell apart", () => {
  const applied = { key: "applied", label: "Applied", kind: "relation", target: "applications", several: false } as const;
  const related = { "app-1": { id: "app-1", title: "Acme", oneLine: "Acme · Engineer" } };
  render(<RelationCell field={applied} value="app-1" related={related} />);
  expect(screen.getByText("Acme · Engineer")).toBeDefined();
});
