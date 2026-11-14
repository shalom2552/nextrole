import { type EntityType, type FieldOfKind, type LabeledValue, type Option, organizationKindsList, paletteList } from "@jobtracker/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fakeOptionListsApi, testId, testPalette } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { EntityInlineField } from "../EntityInlineField";
import { LabeledValuesControl } from "./controls";

const color = testPalette[0]?.id as string;
const kinds: Option[] = [
  { id: testId(10), name: "Employer", position: 0, color, extras: {} },
  { id: testId(11), name: "Agency", position: 1, color, extras: {} },
];
const field: FieldOfKind<"labeledValues"> = { key: "methods", label: "Methods", kind: "labeledValues", list: "organization-kinds" };
const rows: LabeledValue[] = [
  { id: testId(1), option: testId(10), value: "linkedin.com/in/jane" },
  { id: testId(2), option: testId(11), value: "@jane" },
];

beforeEach(() => {
  vi.stubGlobal("fetch", fakeOptionListsApi([paletteList, organizationKindsList], { palette: structuredClone(testPalette), "organization-kinds": structuredClone(kinds) }).fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderInApp(content: () => React.ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: content }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
}

function inForm(onChange: (value: unknown) => void) {
  renderInApp(() => <LabeledValuesControl id="methods" name="contacts-methods" field={field} value={rows} invalid={false} onChange={onChange} />);
}

function inPlace(onSave: (field: unknown, value: unknown) => Promise<string | null>) {
  renderInApp(() => <EntityInlineField type={{ slug: "contacts" } as EntityType} id="methods" field={field} value={rows} onSave={onSave} />);
}

async function row(index: number) {
  const items = await screen.findAllByRole("listitem");
  return items[index] as HTMLElement;
}

async function pick(picker: HTMLElement, name: string) {
  fireEvent.click(picker);
  fireEvent.click(await within(await screen.findByRole("listbox")).findByRole("option", { name }));
}

test("each row shows its kind and its value, in order", async () => {
  inForm(vi.fn());

  const first = await row(0);
  expect(await within(first).findByText("Employer")).toBeDefined();
  expect((within(first).getByRole("textbox", { name: "Value" }) as HTMLTextAreaElement).value).toBe("linkedin.com/in/jane");
  expect((within(await row(1)).getByRole("textbox", { name: "Value" }) as HTMLTextAreaElement).value).toBe("@jane");
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});

test("a typed value saves in place on Enter", async () => {
  const onSave = vi.fn(async () => null);
  inPlace(onSave);

  const input = within(await row(1)).getByRole("textbox", { name: "Value" });
  input.focus();
  fireEvent.change(input, { target: { value: "@janedoe" } });
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.keyDown(input, { key: "Enter" });

  expect(onSave).toHaveBeenCalledWith(field, [rows[0], { ...rows[1], value: "@janedoe" }]);
});

test("a typed value in a form goes to onChange", async () => {
  const onChange = vi.fn();
  inForm(onChange);

  fireEvent.change(within(await row(0)).getByRole("textbox", { name: "Value" }), { target: { value: "github.com/jane" } });

  expect(onChange).toHaveBeenCalledWith([{ ...rows[0], value: "github.com/jane" }, rows[1]]);
});

test("changing a kind saves in place at once", async () => {
  const onSave = vi.fn(async () => null);
  inPlace(onSave);

  await within(await row(0)).findByText("Employer");
  await pick(within(await row(0)).getByRole("combobox", { name: "Method" }), "Agency");

  expect(onSave).toHaveBeenCalledWith(field, [{ ...rows[0], option: testId(11) }, rows[1]]);
});

test("deleting a row saves in place at once", async () => {
  const onSave = vi.fn(async () => null);
  inPlace(onSave);

  fireEvent.click(await screen.findByRole("button", { name: "Delete @jane" }));

  expect(onSave).toHaveBeenCalledWith(field, [rows[0]]);
});

test("a new row is sent only once it has a kind and a value", async () => {
  const onChange = vi.fn();
  inForm(onChange);

  const value = await screen.findByRole("textbox", { name: "New value" });
  fireEvent.change(value, { target: { value: "github.com/jane" } });
  fireEvent.blur(value);
  expect(onChange).not.toHaveBeenCalled();

  await pick(screen.getByRole("combobox", { name: "New kind" }), "Agency");

  expect(onChange).toHaveBeenCalledWith([...rows, { option: testId(11), value: "github.com/jane" }]);
  expect((screen.getByRole("textbox", { name: "New value" }) as HTMLTextAreaElement).value).toBe("");
});

test("a new row in place saves when its value is entered after its kind", async () => {
  const onSave = vi.fn(async () => null);
  inPlace(onSave);

  await pick(await screen.findByRole("combobox", { name: "New kind" }), "Employer");
  expect(onSave).not.toHaveBeenCalled();
  const value = screen.getByRole("textbox", { name: "New value" });
  value.focus();
  fireEvent.change(value, { target: { value: "jane@example.com" } });
  fireEvent.keyDown(value, { key: "Enter" });

  expect(onSave).toHaveBeenCalledWith(field, [...rows, { option: testId(10), value: "jane@example.com" }]);
});

async function addInPlace(kind: string, text: string) {
  await pick(await screen.findByRole("combobox", { name: "New kind" }), kind);
  const value = screen.getByRole("textbox", { name: "New value" }) as HTMLTextAreaElement;
  value.focus();
  fireEvent.change(value, { target: { value: text } });
  fireEvent.keyDown(value, { key: "Enter" });
  return value;
}

test("a new row whose save is refused goes back to the add row", async () => {
  inPlace(vi.fn(async () => "Value is too long."));

  const value = await addInPlace("Employer", "github.com/jane");

  await waitFor(() => expect(value.value).toBe("github.com/jane"));
  expect(within(screen.getByRole("combobox", { name: "New kind" })).getByText("Employer")).toBeDefined();
  expect(within(screen.getByRole("group", { name: "Methods" })).getAllByRole("listitem")).toHaveLength(2);
});

test("a new row whose save fails stays on screen with the error", async () => {
  inPlace(vi.fn(async () => Promise.reject(new Error("Could not reach the server."))));

  const value = await addInPlace("Employer", "github.com/jane");

  expect((await screen.findByRole("alert")).textContent).toBe("Could not reach the server.");
  expect((within(await row(2)).getByRole("textbox", { name: "Value" }) as HTMLTextAreaElement).value).toBe("github.com/jane");
  expect(value.value).toBe("");
});

test("Escape in the add row clears it", async () => {
  inPlace(vi.fn(async () => null));

  const kind = await screen.findByRole("combobox", { name: "New kind" });
  const value = screen.getByRole("textbox", { name: "New value" }) as HTMLTextAreaElement;
  fireEvent.change(value, { target: { value: "github.com/jane" } });
  fireEvent.click(kind);
  fireEvent.keyDown(await screen.findByRole("listbox"), { key: "Escape" });
  expect(value.value).toBe("github.com/jane");

  fireEvent.keyDown(value, { key: "Escape" });

  expect(value.value).toBe("");
});

test("a half-filled new row stays on blur", async () => {
  const onSave = vi.fn(async () => null);
  inPlace(onSave);

  const value = (await screen.findByRole("textbox", { name: "New value" })) as HTMLTextAreaElement;
  value.focus();
  fireEvent.change(value, { target: { value: "github.com/jane" } });
  fireEvent.blur(value);
  expect(value.value).toBe("github.com/jane");

  fireEvent.change(value, { target: { value: "" } });
  await pick(screen.getByRole("combobox", { name: "New kind" }), "Agency");
  fireEvent.blur(value);

  expect(within(screen.getByRole("combobox", { name: "New kind" })).getByText("Agency")).toBeDefined();
  expect(onSave).not.toHaveBeenCalled();
});

test("only a value that is a web address gets an open button", async () => {
  inForm(vi.fn());

  const link = await within(await row(0)).findByRole("link", { name: "Open linkedin.com/in/jane" });
  expect(link.getAttribute("href")).toBe("https://linkedin.com/in/jane");
  expect(link.getAttribute("target")).toBe("_blank");
  expect(within(await row(1)).queryByRole("link")).toBeNull();
});
