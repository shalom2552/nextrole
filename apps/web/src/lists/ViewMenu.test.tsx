import { copy } from "@nextrole/shared";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { WithQueries } from "../test-queries";
import { ViewMenu, type ViewMenuActions } from "./ViewMenu";

const desktopWidth = window.innerWidth;
afterEach(() => {
  window.innerWidth = desktopWidth;
});

function actions(overrides: Partial<ViewMenuActions> = {}): ViewMenuActions {
  return {
    onMakeDefault: vi.fn(async () => true),
    onDelete: vi.fn(async () => true),
    onRename: vi.fn(async () => undefined),
    ...overrides,
  };
}

function Harness({ naming = false, ...props }: ViewMenuActions & { naming?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <ViewMenu
      view={{ id: "v1", name: "Remote roles" }}
      naming={naming}
      open={open}
      onOpenChange={setOpen}
      trigger={
        <button type="button" role="tab" aria-selected>
          Remote roles
        </button>
      }
      {...props}
    />
  );
}

function renderMenu(props: ViewMenuActions & { naming?: boolean }) {
  render(<Harness {...props} />, { wrapper: WithQueries });
  return screen.getByRole("tab", { name: "Remote roles" });
}

async function openMenu(tab: HTMLElement) {
  fireEvent.click(tab);
  return screen.findByRole("dialog", { name: copy.lists.views.options });
}

const nameBox = (menu: HTMLElement) => within(menu).getByRole("textbox", { name: copy.lists.views.name }) as HTMLTextAreaElement;

test("on a desktop the menu opens on the name, all of it selected so typing replaces it", async () => {
  const menu = await openMenu(renderMenu(actions()));
  const name = nameBox(menu);
  expect(document.activeElement).toBe(name);
  expect([name.selectionStart, name.selectionEnd]).toEqual([0, "Remote roles".length]);
});

test("Enter saves the name, then closes the menu with focus back on the tab", async () => {
  const props = actions();
  const tab = renderMenu(props);
  const name = nameBox(await openMenu(tab));
  fireEvent.change(name, { target: { value: "Berlin" } });
  fireEvent.keyDown(name, { key: "Enter" });

  expect(props.onRename).toHaveBeenCalledWith("Berlin");
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(tab);
});

test("Escape first puts back a name being typed, then closes the menu", async () => {
  const props = actions();
  const tab = renderMenu(props);
  const menu = await openMenu(tab);
  const name = nameBox(menu);
  fireEvent.change(name, { target: { value: "Berlin" } });

  fireEvent.keyDown(name, { key: "Escape" });
  expect(name.value).toBe("Remote roles");
  expect(screen.getByRole("dialog", { name: copy.lists.views.options })).toBe(menu);

  fireEvent.keyDown(name, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(tab);
  expect(props.onRename).not.toHaveBeenCalled();
});

test.each([
  ["taken", "Remote ROLES", copy.common.nameTakenError(copy.terms.view)],
  ["empty", "", copy.common.requiredError(copy.lists.views.name)],
])("a %s name is refused at the field in the api's words, and the menu stays open on it", async (_, typed, reason) => {
  const props = actions({ onRename: vi.fn(() => Promise.reject(new ApiError(reason, 409, { name: reason }))) });
  const menu = await openMenu(renderMenu(props));
  const name = nameBox(menu);
  fireEvent.change(name, { target: { value: typed } });
  fireEvent.keyDown(name, { key: "Enter" });

  expect(await within(menu).findByText(reason)).toBeDefined();
  expect(name.getAttribute("aria-invalid")).toBe("true");
  expect(name.value).toBe(typed);
  await waitFor(() => expect(document.activeElement).toBe(name));
  expect(screen.getByRole("dialog", { name: copy.lists.views.options })).toBe(menu);
});

test("a name still typed when the menu is dismissed from outside is saved", async () => {
  const props = actions();
  const name = nameBox(await openMenu(renderMenu(props)));
  fireEvent.change(name, { target: { value: "Berlin" } });
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  fireEvent.pointerDown(document.body, { button: 0 });
  fireEvent.click(document.body);

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(props.onRename).toHaveBeenCalledWith("Berlin");
});

test("the menu has Make Default and Delete View, and no Save changes or Reset changes", async () => {
  const menu = await openMenu(renderMenu(actions()));
  expect(within(menu).queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();
  expect(within(menu).queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull();
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((row) => row.textContent),
  ).toEqual([copy.lists.views.makeDefault, copy.lists.views.delete]);
  cleanup();

  const first = await openMenu(renderMenu({ ...actions(), onMakeDefault: undefined }));
  expect(
    within(first)
      .getAllByRole("menuitem")
      .map((row) => row.textContent),
  ).toEqual([copy.lists.views.delete]);
});

test("on a phone, a new view's placeholder name is selected when the name is first tapped, to be typed over", async () => {
  window.innerWidth = 400;
  const name = nameBox(await openMenu(renderMenu({ ...actions(), naming: true })));
  act(() => name.focus());
  name.setSelectionRange(name.value.length, name.value.length);
  await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  expect([name.selectionStart, name.selectionEnd]).toEqual([0, "Remote roles".length]);

  name.setSelectionRange(2, 2);
  act(() => name.blur());
  act(() => name.focus());
  await act(() => new Promise((resolve) => requestAnimationFrame(resolve)));
  expect([name.selectionStart, name.selectionEnd]).toEqual([2, 2]);
});

test("Make Default calls back and closes the menu once it is done", async () => {
  const props = actions();
  const menu = await openMenu(renderMenu(props));
  fireEvent.click(within(menu).getByRole("menuitem", { name: copy.lists.views.makeDefault }));
  expect(props.onMakeDefault).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("Delete view deletes at once with no question, and a delete that failed leaves the menu open", async () => {
  const failing = actions({ onDelete: vi.fn(async () => false) });
  const menu = await openMenu(renderMenu(failing));
  fireEvent.click(within(menu).getByRole("menuitem", { name: copy.lists.views.delete }));
  expect(failing.onDelete).toHaveBeenCalledOnce();
  await act(async () => {});
  expect(screen.getByRole("dialog", { name: copy.lists.views.options })).toBe(menu);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  cleanup();

  const props = actions();
  fireEvent.click(within(await openMenu(renderMenu(props))).getByRole("menuitem", { name: copy.lists.views.delete }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("on a phone the menu is a sheet that takes no focus into the name, with rows a finger tall", async () => {
  window.innerWidth = 400;
  const sheet = await openMenu(renderMenu(actions()));
  const name = nameBox(sheet);
  expect(document.activeElement).not.toBe(name);
  expect(sheet.contains(document.activeElement)).toBe(true);
  for (const label of [copy.lists.views.makeDefault, copy.lists.views.delete]) {
    expect(within(sheet).getByRole("menuitem", { name: label }).className).toContain("min-h-picker-item-phone");
  }
});
