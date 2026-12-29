import { changeToast, copy, defineOptionList, list, type Option, paletteList, stagesList, userListDefinition } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../api/query-client";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { UndoProvider } from "../undo/undo";
import { fakeOptionListsApi, testId, testPalette } from "./fake-api";
import { useListDefinition } from "./api";
import { OptionPicker } from "./OptionPicker";

const workModes = defineOptionList({
  slug: "work-modes",
  title: "Work modes",
  hint: "",
  labels: { title: { one: "Work mode", many: "Work modes" }, sentence: { one: "work mode", many: "work modes" } },
  color: "palette",
  extras: {},
});

const modes: Option[] = [
  { id: testId(10), name: "Remote", position: 0, color: testPalette[0]?.id as string, extras: {} },
  { id: testId(11), name: "Office", position: 1, color: testPalette[1]?.id as string, extras: {} },
];

const cities = defineOptionList({
  slug: "cities",
  title: "Cities",
  hint: "",
  labels: { title: { one: "City", many: "Cities" }, sentence: { one: "city", many: "cities" } },
  color: "palette",
  extras: {},
});

const cityNames = ["Remote", "Office", "Oslo", "Paris", "Rome", "Tokyo", "Lima"];
const longList: Option[] = cityNames.map((name, index) => ({
  id: testId(20 + index),
  name,
  position: index,
  color: testPalette[0]?.id as string,
  extras: {},
}));

let api: ReturnType<typeof fakeOptionListsApi>;

beforeEach(() => {
  api = fakeOptionListsApi([paletteList, workModes, cities, stagesList], {
    palette: structuredClone(testPalette),
    "work-modes": structuredClone(modes),
    cities: structuredClone(longList),
  });
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function SinglePicker() {
  const [value, setValue] = useState<string | null>(null);
  return <OptionPicker definition={workModes} label="Work mode" value={value} onChange={setValue} />;
}

function LongPicker() {
  const [value, setValue] = useState<string | null>(null);
  return <OptionPicker definition={cities} label="City" value={value} onChange={setValue} />;
}

function MultiPicker() {
  const [value, setValue] = useState<string[]>([]);
  return <OptionPicker definition={workModes} label="Work modes" multiple value={value} onChange={setValue} />;
}

function SavingPicker({ onSave }: { onSave: (before: number) => void }) {
  const [value, setValue] = useState<readonly string[]>([]);
  const save = (next: string[]) => {
    onSave(value.length);
    setValue(next);
  };
  return <OptionPicker definition={workModes} label="Work modes" multiple value={value} onChange={save} />;
}

function renderInApp(picker: () => React.ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component: picker }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
}

async function open(name: string) {
  fireEvent.click(await screen.findByRole("combobox", { name }));
  return screen.findByRole("listbox");
}

test("choosing an option selects it and closes the picker", async () => {
  renderInApp(SinglePicker);

  const list = await open("Work mode");
  fireEvent.click(await within(list).findByRole("option", { name: "Office" }));

  expect(screen.queryByRole("listbox")).toBeNull();
  expect(screen.getByRole("combobox", { name: "Work mode" }).textContent).toContain("Office");
});

test("a name not in a long list can be created on the spot and is selected", async () => {
  renderInApp(LongPicker);

  await open("City");
  fireEvent.change(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { target: { value: "Hybrid" } });
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.picker.create("Hybrid") }));

  expect(await screen.findByText(changeToast({ kind: "added", thing: cities.labels }) as string)).toBeDefined();
  expect(api.lists.cities?.map((option) => option.name)).toEqual([...cityNames, "Hybrid"]);
  expect((await screen.findByRole("combobox", { name: "City" })).textContent).toContain("Hybrid");
});

test("a refused new name says why inside the menu, until the name is changed", async () => {
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (init?.method === "POST" ? Response.json({ message: copy.common.unexpectedError }, { status: 400 }) : api.fetch(url, init)));
  renderInApp(LongPicker);
  await open("City");
  const search = screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate);
  fireEvent.change(search, { target: { value: "Hybrid" } });
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.picker.create("Hybrid") }));

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain(copy.optionLists.picker.addError("Hybrid"));
  expect(alert.closest("[data-slot=option-picker]")).not.toBeNull();

  fireEvent.change(search, { target: { value: "Hybri" } });
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
});

test("an existing name, in any case, is not offered for creation", async () => {
  renderInApp(LongPicker);

  await open("City");
  fireEvent.change(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { target: { value: "remote" } });

  expect(await screen.findByRole("option", { name: "Remote" })).toBeDefined();
  expect(screen.queryByRole("option", { name: copy.optionLists.picker.create("remote") })).toBeNull();
  expect(screen.queryByRole("option", { name: "Office" })).toBeNull();
});

test("search matches option names, not their ids", async () => {
  renderInApp(LongPicker);

  await open("City");
  fireEvent.change(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { target: { value: "a1b2" } });

  expect(screen.queryByRole("option", { name: "Remote" })).toBeNull();
  expect(screen.queryByRole("option", { name: "Office" })).toBeNull();
  expect(await screen.findByRole("option", { name: copy.optionLists.picker.create("a1b2") })).toBeDefined();
});

test("a multi option picker toggles options and stays open", async () => {
  renderInApp(MultiPicker);

  const list = await open("Work modes");
  fireEvent.click(await within(list).findByRole("option", { name: "Remote" }));
  fireEvent.click(within(list).getByRole("option", { name: "Office" }));
  const picker = screen.getByRole("combobox", { name: "Work modes" });
  expect(picker.textContent).toContain("Remote");
  expect(picker.textContent).toContain("Office");

  fireEvent.click(within(list).getByRole("option", { name: "Remote" }));
  expect(picker.textContent).not.toContain("Remote");
});

test("Edit list opens the list's editor in a dialog, with no Save button", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.click(await screen.findByRole("button", { name: copy.optionLists.picker.editList }));
  const panel = await screen.findByRole("dialog", { name: "Work modes" });
  expect(within(panel).queryByRole("button", { name: copy.common.save })).toBeNull();
  expect(await within(panel).findAllByRole("textbox", { name: copy.optionLists.name })).not.toHaveLength(0);
});

test("Edit list opens the editor once the picker has finished closing, and the editor takes the focus", async () => {
  const leaving = document.createElement("style");
  leaving.textContent = "[data-slot=option-picker][data-state=closed] { animation-name: leave; }";
  document.head.append(leaving);
  try {
    renderInApp(SinglePicker);
    const picker = (await open("Work mode")).closest("[data-slot=option-picker]") as HTMLElement;
    fireEvent.click(await screen.findByRole("button", { name: copy.optionLists.picker.editList }));
    expect(picker.getAttribute("data-state")).toBe("closed");
    expect(document.querySelector("[data-slot=dialog-content]")).toBeNull();

    act(() => {
      picker.dispatchEvent(Object.assign(new Event("animationend", { bubbles: true }), { animationName: "leave" }));
    });
    const panel = await screen.findByRole("dialog", { name: "Work modes" });
    expect(picker.isConnected).toBe(false);
    await waitFor(() => expect(panel.contains(document.activeElement)).toBe(true));
  } finally {
    leaving.remove();
  }
});

test("Edit list names the add box by the list's own noun, Stages and a user list alike", async () => {
  const reading = { id: testId(90), title: "Reading list", colored: false };
  api.userLists.push(reading);
  api.lists.stages = [];
  api.lists[reading.id] = [];
  const own = userListDefinition(reading);
  renderInApp(() => (
    <>
      <OptionPicker definition={stagesList} label={stagesList.title} value={null} onChange={() => {}} />
      <OptionPicker definition={own} label={own.title} value={null} onChange={() => {}} />
    </>
  ));

  await open(stagesList.title);
  fireEvent.click(await screen.findByRole("button", { name: copy.optionLists.picker.editList }));
  const stages = await screen.findByRole("dialog", { name: stagesList.title });
  expect(await within(stages).findByRole("textbox", { name: copy.optionLists.options.addLabel(stagesList.labels) })).toBeDefined();
  expect(within(stages).queryByRole("textbox", { name: copy.optionLists.sheet.nameLabel })).toBeNull();
  fireEvent.keyDown(stages, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  await open(own.title);
  fireEvent.click(await screen.findByRole("button", { name: copy.optionLists.picker.editList }));
  const sheet = await screen.findByRole("dialog", { name: own.title });
  expect(await within(sheet).findByRole("textbox", { name: copy.optionLists.options.addLabel(copy.terms.option) })).toBeDefined();
  expect(within(sheet).getByRole("textbox", { name: copy.optionLists.sheet.nameLabel })).toBeDefined();
});

const reading = { id: testId(90), title: "Reading list", colored: false };

function ReadingPicker() {
  const [value, setValue] = useState<string | null>(null);
  return <OptionPicker definition={useListDefinition(reading.id)} label={reading.title} value={value} onChange={setValue} />;
}

test("Edit list shows the list's Color switch, off, and turning it on gives every row its swatch there and every option its dot in the menu", async () => {
  api.userLists.push({ ...reading });
  api.lists[reading.id] = structuredClone(modes);
  const own = userListDefinition(reading);
  renderInApp(ReadingPicker);

  await open(own.title);
  fireEvent.click(await screen.findByRole("button", { name: copy.optionLists.picker.editList }));
  const sheet = await screen.findByRole("dialog", { name: own.title });
  await within(sheet).findAllByRole("textbox", { name: copy.optionLists.name });
  const colorSwitch = within(sheet).getByRole("switch", { name: copy.terms.color.title.one });
  expect(colorSwitch.getAttribute("aria-checked")).toBe("false");
  expect(within(sheet).queryByRole("button", { name: copy.optionLists.colors.colorOf("Remote") })).toBeNull();

  fireEvent.click(colorSwitch);

  expect(await within(sheet).findByRole("button", { name: copy.optionLists.colors.colorOf("Remote") })).toBeDefined();
  expect(api.saves).toEqual([]);
  fireEvent.keyDown(sheet, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  const list = await open(own.title);
  const options = await within(list).findAllByRole("option", { name: /Remote|Office/ });
  expect(options.map((option) => option.querySelector("[data-slot=color-dot]") !== null)).toEqual([true, true]);
});

test("Stages, colored by its own section, has no Color switch in Edit list", async () => {
  api.lists.stages = [];
  renderInApp(() => <OptionPicker definition={stagesList} label={stagesList.title} value={null} onChange={() => {}} />);

  await open(stagesList.title);
  fireEvent.click(await screen.findByRole("button", { name: copy.optionLists.picker.editList }));
  const stages = await screen.findByRole("dialog", { name: stagesList.title });
  await within(stages).findByRole("textbox", { name: copy.optionLists.options.addLabel(stagesList.labels) });
  expect(within(stages).queryByRole("switch")).toBeNull();
});

test("the Edit list row stays under the options while a search hides them all", async () => {
  renderInApp(LongPicker);

  await open("City");
  fireEvent.change(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { target: { value: "zzz" } });

  expect(screen.queryByRole("option", { name: "Office" })).toBeNull();
  expect(screen.getByRole("button", { name: copy.optionLists.picker.editList })).toBeDefined();
});

test("Escape in a name being typed puts it back and keeps the editor's dialog open", async () => {
  renderInApp(SinglePicker);

  await open("Work mode");
  fireEvent.click(await screen.findByRole("button", { name: copy.optionLists.picker.editList }));
  const panel = await screen.findByRole("dialog", { name: "Work modes" });
  const name = (await within(panel).findAllByRole("textbox", { name: copy.optionLists.name }))[0] as HTMLTextAreaElement;
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Remote first" } });
  fireEvent.keyDown(name, { key: "Escape" });

  expect(name.value).toBe("Remote");
  expect(screen.getByRole("dialog", { name: "Work modes" })).toBe(panel);
  expect(api.saves).toEqual([]);
});

test("the menu lists the options by name, each with a check box, the chosen ones checked, then the Edit list row", async () => {
  renderInApp(MultiPicker);

  const list = await open("Work modes");
  fireEvent.click(await within(list).findByRole("option", { name: "Office" }));
  const menu = list.closest("[data-slot=option-picker]") as HTMLElement;
  const options = within(menu).getAllByRole("option");
  const edit = within(menu).getByRole("button", { name: copy.optionLists.picker.editList });

  expect(options.map((option) => [option.textContent, option.getAttribute("aria-checked"), option.querySelector("[data-slot=checkbox]")?.getAttribute("data-state")])).toEqual([
    ["Remote", "false", "unchecked"],
    ["Office", "true", "checked"],
  ]);
  expect((options[1] as Node).compareDocumentPosition(edit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole("combobox", { name: "Work modes" }).textContent).toBe("Office");
});

const coloredModes = { ...workModes, colored: true };

function ColoredPicker() {
  const [value, setValue] = useState<string | null>(testId(11));
  return <OptionPicker definition={coloredModes} label="Colored mode" value={value} onChange={setValue} />;
}

function ColoredAndPlain() {
  return (
    <>
      <ColoredPicker />
      <SinglePicker />
    </>
  );
}

test("a colored list shows each option's dot in the menu and the chosen one's in the box; a plain list shows none", async () => {
  renderInApp(ColoredAndPlain);

  const box = await screen.findByRole("combobox", { name: "Colored mode" });
  await waitFor(() => expect(box.querySelector("[data-slot=color-dot]")).not.toBeNull());
  expect(box.textContent).toBe("Office");
  const list = await open("Colored mode");
  const options = await within(list).findAllByRole("option", { name: /Remote|Office/ });
  expect(options.map((option) => option.querySelector("[data-slot=color-dot]") !== null)).toEqual([true, true]);
  fireEvent.keyDown(list, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  const plain = await open("Work mode");
  expect(plain.querySelector("[data-slot=color-dot]")).toBeNull();
});

function ColoredMultiPicker() {
  const [value, setValue] = useState<string[]>([testId(10), testId(11)]);
  return <OptionPicker definition={coloredModes} label="Colored modes" multiple value={value} onChange={setValue} />;
}

test("a several-values box from a colored list shows a dot by each chosen name, as its table cell does", async () => {
  renderInApp(ColoredMultiPicker);

  const box = await screen.findByRole("combobox", { name: "Colored modes" });
  await waitFor(() => expect(box.querySelectorAll("[data-slot=color-option] [data-slot=color-dot]")).toHaveLength(2));
  expect(box.querySelector(".sr-only")?.textContent).toBe(list(["Remote", "Office"], "and"));
});

test("a short list also has the search field, on top of the options, so a choice can be created", async () => {
  renderInApp(SinglePicker);

  const list = await open("Work mode");
  const search = screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate);
  expect(search.compareDocumentPosition(within(list).getAllByRole("option")[0] as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  fireEvent.change(search, { target: { value: "Hybrid" } });

  expect(await screen.findByRole("option", { name: copy.optionLists.picker.create("Hybrid") })).toBeDefined();
  expect(screen.getByRole("button", { name: copy.optionLists.picker.editList })).toBeDefined();
});

test("a single picker offers None first, checked while nothing is chosen, and choosing it clears the value", async () => {
  renderInApp(SinglePicker);

  let list = await open("Work mode");
  const none = within(list).getAllByRole("option")[0] as HTMLElement;
  expect(none.textContent).toBe(copy.common.none);
  expect(none.getAttribute("aria-checked")).toBe("true");
  fireEvent.click(within(list).getByRole("option", { name: "Office" }));

  list = await open("Work mode");
  expect(within(list).getByRole("option", { name: copy.common.none }).getAttribute("aria-checked")).toBe("false");
  fireEvent.click(within(list).getByRole("option", { name: copy.common.none }));

  expect(screen.queryByRole("listbox")).toBeNull();
  expect(screen.getByRole("combobox", { name: "Work mode" }).textContent).toBe(copy.common.none);
});

test("a single picker's rows, None too, say which one is chosen to a screen reader", async () => {
  renderInApp(SinglePicker);

  let list = await open("Work mode");
  expect(within(list).getByRole("option", { name: copy.common.none }).getAttribute("aria-checked")).toBe("true");
  expect(within(list).getByRole("option", { name: "Office" }).getAttribute("aria-checked")).toBe("false");
  fireEvent.click(within(list).getByRole("option", { name: "Office" }));

  list = await open("Work mode");
  expect(within(list).getByRole("option", { name: copy.common.none }).getAttribute("aria-checked")).toBe("false");
  expect(within(list).getByRole("option", { name: "Office" }).getAttribute("aria-checked")).toBe("true");
});

test("None hides while a search has text", async () => {
  renderInApp(LongPicker);

  await open("City");
  expect(screen.getByRole("option", { name: copy.common.none })).toBeDefined();
  fireEvent.change(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { target: { value: "o" } });

  expect(screen.queryByRole("option", { name: copy.common.none })).toBeNull();
});

test("a multi option picker has no None", async () => {
  renderInApp(MultiPicker);

  const list = await open("Work modes");

  expect(within(list).queryByRole("option", { name: copy.common.none })).toBeNull();
});

test("on a phone the menu is a sheet, and Edit list pushes the editor onto it with a way back", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 500;
  try {
    renderInApp(SinglePicker);

    fireEvent.click(await screen.findByRole("combobox", { name: "Work mode" }));
    const sheet = await screen.findByRole("dialog", { name: "Work mode" });
    fireEvent.click(within(sheet).getByRole("button", { name: copy.optionLists.picker.editList }));
    expect(await screen.findByRole("dialog", { name: "Work modes" })).toBe(sheet);

    fireEvent.click(within(sheet).getByRole("button", { name: copy.common.back }));
    expect(await screen.findByRole("dialog", { name: "Work mode" })).toBe(sheet);
    expect(within(sheet).getByRole("option", { name: "Remote" })).toBeDefined();
  } finally {
    window.innerWidth = desktopWidth;
  }
});

test("the search is a one-row textarea so Android Chrome shows no autofill buttons, with the combobox wiring kept, and pasted line breaks become spaces", async () => {
  renderInApp(LongPicker);

  await open("City");
  const search = screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate) as HTMLTextAreaElement;

  expect(search.tagName).toBe("TEXTAREA");
  expect(search.getAttribute("rows")).toBe("1");
  expect(search.getAttribute("wrap")).toBe("off");
  expect(search.getAttribute("autocomplete")).toBe("off");
  expect(search.getAttribute("aria-controls")).toBe(screen.getByRole("listbox").id);
  expect(document.activeElement).toBe(search);
  fireEvent.change(search, { target: { value: "New\nYork" } });
  expect(search.value).toBe("New York");
});

function FormPicker({ onSubmit }: { onSubmit: () => void }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <OptionPicker definition={cities} label="City" value={value} onChange={setValue} />
    </form>
  );
}

test("arrow keys move the active option and Enter picks it without submitting a surrounding form", async () => {
  const submitted = vi.fn();
  renderInApp(() => <FormPicker onSubmit={submitted} />);

  await open("City");
  const search = screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate);
  fireEvent.keyDown(search, { key: "ArrowDown" });
  const active = screen.getAllByRole("option").find((option) => option.getAttribute("aria-selected") === "true");
  fireEvent.keyDown(search, { key: "Enter" });

  expect(submitted).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  expect(screen.getByRole("combobox", { name: "City" }).textContent).toContain(active?.textContent ?? "missing");
});

function listAnswers(answer: () => Promise<Response>) {
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url === "/api/option-lists/work-modes" && (init?.method ?? "GET") === "GET" ? answer() : api.fetch(url, init)));
}

test("while its options load, the picker says so and offers no Create", async () => {
  listAnswers(() => new Promise(() => {}));
  renderInApp(SinglePicker);
  const list = await open("Work mode");

  fireEvent.change(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { target: { value: "Remote" } });

  expect(within(list).getByText(copy.optionLists.picker.loading)).toBeDefined();
  expect(within(list).queryByRole("option", { name: copy.optionLists.picker.create("Remote") })).toBeNull();
  expect(within(list).queryByText(copy.common.noMatches)).toBeNull();
});

test("options that failed to load say why and offer Retry, never Create", async () => {
  let fail = true;
  listAnswers(async () => (fail ? Response.json({ message: copy.common.unexpectedError }, { status: 500 }) : api.fetch("/api/option-lists/work-modes")));
  renderInApp(SinglePicker);
  const list = await open("Work mode");
  fireEvent.change(screen.getByPlaceholderText(copy.optionLists.picker.searchOrCreate), { target: { value: "Remote" } });

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(within(list).queryByRole("alert")).toBeNull();
  expect(within(list).queryByRole("option", { name: copy.optionLists.picker.create("Remote") })).toBeNull();

  fail = false;
  fireEvent.click(within(list).getByRole("option", { name: copy.common.retry }));
  expect(await within(list).findByRole("option", { name: "Remote" })).toBeDefined();
});

function SetPicker() {
  const [value, setValue] = useState<string | null>(modes[0]?.id ?? null);
  return <OptionPicker definition={workModes} label="Work mode" value={value} onChange={setValue} />;
}

test("a set value never reads as empty while its list loads or after it failed", async () => {
  let answer: (response: Response) => void = () => {};
  listAnswers(() => new Promise((resolve) => (answer = resolve)));
  renderInApp(SetPicker);
  const trigger = await screen.findByRole("combobox", { name: "Work mode" });

  expect(trigger.getAttribute("aria-busy")).toBe("true");
  expect(trigger.textContent).toBe("");

  act(() => answer(Response.json({ message: copy.common.unexpectedError }, { status: 500 })));
  await waitFor(() => expect(trigger.getAttribute("aria-busy")).toBeNull());
  expect(trigger.textContent).not.toBe("");
  expect(trigger.textContent).not.toContain(copy.common.none);
});

describe("on a phone inside a dialog", () => {
  const desktopWidth = window.innerWidth;

  beforeEach(() => {
    window.innerWidth = 500;
  });

  afterEach(() => {
    window.innerWidth = desktopWidth;
  });

  const inDialog = (Picker: () => React.ReactElement) => () => (
    <ResponsiveDialog open onOpenChange={() => {}} title="Link">
      <Picker />
    </ResponsiveDialog>
  );

  test("the menu opens as a page of the sheet with a way back, and choosing an option goes back with it set", async () => {
    renderInApp(inDialog(SinglePicker));
    const sheet = await screen.findByRole("dialog", { name: "Link" });

    fireEvent.click(await within(sheet).findByRole("combobox", { name: "Work mode" }));
    expect(await screen.findByRole("dialog", { name: "Work mode" })).toBe(sheet);
    fireEvent.click(within(sheet).getByRole("button", { name: copy.common.back }));
    expect(await screen.findByRole("dialog", { name: "Link" })).toBe(sheet);

    fireEvent.click(within(sheet).getByRole("combobox", { name: "Work mode" }));
    fireEvent.click(await within(sheet).findByRole("option", { name: "Remote" }));
    expect(await screen.findByRole("dialog", { name: "Link" })).toBe(sheet);
    expect(within(sheet).getByRole("combobox", { name: "Work mode" }).textContent).toContain("Remote");
  });

  test("a multi option picker's page stays open, checks each choice and takes one back", async () => {
    const saved: number[] = [];
    const onSave = (before: number) => saved.push(before);
    renderInApp(inDialog(() => <SavingPicker onSave={onSave} />));
    const sheet = await screen.findByRole("dialog", { name: "Link" });
    fireEvent.click(await within(sheet).findByRole("combobox", { name: "Work modes" }));

    fireEvent.click(await within(sheet).findByRole("option", { name: "Remote" }));
    fireEvent.click(within(sheet).getByRole("option", { name: "Office" }));
    fireEvent.click(within(sheet).getByRole("option", { name: "Remote" }));
    expect(saved).toEqual([0, 1, 2]);

    fireEvent.click(within(sheet).getByRole("button", { name: copy.common.back }));
    const picker = await within(sheet).findByRole("combobox", { name: "Work modes" });
    expect(picker.textContent).toContain("Office");
    expect(picker.textContent).not.toContain("Remote");
  });
});
