import { applicationType, copy, type FieldOfKind, waitingField, waitingStates, type Option, organizationKindsList, paletteList } from "@nextrole/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createQueryClient } from "../../api/query-client";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fakeOptionListsApi, testId, testPalette } from "../../option-lists/fake-api";
import { fixedListMarks } from "../../fixed-lists/marks";
import { CheckboxCell, DateCell, FixedOptionCell, OptionCell, RelationCell, SalaryCell } from "./cells";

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

const dot = () => document.querySelector("[data-slot=color-dot]");

test.each([
  ["a list with its color off", false, undefined],
  ["a colored list in plain mode", true, true],
])("an option of %s shows as plain text, with no color dot", async (_case, colored, plain) => {
  renderCell(colored, plain);
  await screen.findByText("Employer");
  expect(document.querySelector("[data-slot=color-option]")).toBeNull();
  expect(dot()).toBeNull();
});

test("an option of a colored list shows as its color's dot and its name", async () => {
  renderCell(true);
  const name = await screen.findByText("Employer");
  await waitFor(() => expect(name.closest("[data-slot=color-option]")?.querySelector("[data-slot=color-dot]")).not.toBeNull());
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
  expect(await screen.findByText(copy.optionLists.picker.notLoaded)).toBeDefined();
  expect(document.querySelector("[aria-busy=true]")).toBeNull();
});

const dateField = (key: string) => applicationType.fields.find((field) => field.key === key) as FieldOfKind<"date">;

test("Applied prints its day alone, while another date with a time prints the time too", () => {
  const { container: applied } = render(<DateCell field={dateField("applied")} value="2026-11-21T12:00:00.000Z" today="2026-12-30" />);
  const { container: lastContact } = render(<DateCell field={dateField("lastContact")} value="2026-11-21T12:00:00.000Z" today="2026-12-30" />);

  expect(applied.textContent).toBe("Nov 21");
  expect(lastContact.textContent).toMatch(/^Nov 21, \d{1,2}:00/);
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
  const related = { "app-1": { id: "app-1", title: "Acme", oneLine: "Acme · Engineer", archived: false } };
  render(<RelationCell field={applied} value="app-1" related={related} />);
  expect(screen.getByText("Acme · Engineer")).toBeDefined();
});

const stateLabels = copy.optionLists.fixed.waitingStates;

test.each(waitingStates.values.map(({ value, label }) => [label, value] as const))("the %s state shows its name after a dot", (label, value) => {
  const { container } = render(<FixedOptionCell field={waitingField} value={value} />);

  expect(container.textContent).toBe(label);
  expect(container.querySelector("[aria-hidden]")).not.toBeNull();
});

test("only Follow-Up Due and Waiting on Me ask for attention; Not Started and Closed stay plain", () => {
  const tones = Object.entries(fixedListMarks[waitingStates.slug]?.tones ?? {});

  expect(tones.filter(([, tone]) => tone === "attention").map(([value]) => value)).toEqual(["followUpDue", "waitingOnMe"]);
  expect(tones.filter(([value]) => value === "notStarted" || value === "closed").map(([, tone]) => tone)).not.toContain("attention");
});

test("a record with no state shows nothing", () => {
  const { container } = render(<FixedOptionCell field={waitingField} value={null} />);

  expect(container.textContent).toBe("");
});

test("a Follow-Up due days ago says how many, in short and in full for a screen reader", () => {
  const followUp = { at: new Date(2026, 10, 20).toISOString(), timed: false, note: null };
  render(<FixedOptionCell field={waitingField} value="followUpDue" values={{ followUp }} today="2026-11-23" />);

  expect(screen.getByText(stateLabels.followUpOverdue("3d"))).toBeDefined();
  expect(screen.getByText(stateLabels.followUpOverdue("3 days"))).toBeDefined();
});

test("a Follow-Up due today shows the state's name alone", () => {
  const followUp = { at: new Date(2026, 10, 23).toISOString(), timed: false, note: null };
  const { container } = render(<FixedOptionCell field={waitingField} value="followUpDue" values={{ followUp }} today="2026-11-23" />);

  expect(container.textContent).toBe(stateLabels.followUpDue);
});
