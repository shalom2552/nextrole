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
    onSaveAsNew: vi.fn(async () => true),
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
  return screen.findByRole("dialog", { name: "View options" });
}

const nameBox = (menu: HTMLElement) => within(menu).getByRole("textbox", { name: "Name" }) as HTMLTextAreaElement;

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
  expect(screen.getByRole("dialog", { name: "View options" })).toBe(menu);

  fireEvent.keyDown(name, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(tab);
  expect(props.onRename).not.toHaveBeenCalled();
});

test.each([
  ["taken", "Remote ROLES", "A view with this name exists. Choose another name."],
  ["empty", "", "Name is required."],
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
  expect(screen.getByRole("dialog", { name: "View options" })).toBe(menu);
});

test("a name still typed when the menu is dismissed from outside is saved", async () => {
  const props = actions();
  const name = nameBox(await openMenu(renderMenu(props)));
  fireEvent.change(name, { target: { value: "Berlin" } });
  // Radix starts listening for a press outside a moment after it opens, and dismisses on the click that ends it.
  await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  fireEvent.pointerDown(document.body, { button: 0 });
  fireEvent.click(document.body);

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(props.onRename).toHaveBeenCalledWith("Berlin");
});

test("the menu has no Save changes, which the tab row holds; Reset changes shows only when given, and resets and closes", async () => {
  const clean = await openMenu(renderMenu(actions()));
  expect(within(clean).queryByRole("button", { name: "Save changes" })).toBeNull();
  expect(within(clean).queryByRole("button", { name: "Reset changes" })).toBeNull();
  expect(within(clean).getByRole("button", { name: "Save as new view" })).toBeDefined();
  cleanup();

  const props = actions({ onReset: vi.fn() });
  const menu = await openMenu(renderMenu(props));
  fireEvent.click(within(menu).getByRole("button", { name: "Reset changes" }));
  expect(props.onReset).toHaveBeenCalledOnce();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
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

test("Save as new view calls back and leaves closing to the caller, whose new view takes over", async () => {
  const props = actions();
  const menu = await openMenu(renderMenu(props));
  fireEvent.click(within(menu).getByRole("button", { name: "Save as new view" }));
  expect(props.onSaveAsNew).toHaveBeenCalledOnce();
  await act(async () => {});
  expect(screen.getByRole("dialog", { name: "View options" })).toBe(menu);
});

test("Delete view deletes at once with no question, and a delete that failed leaves the menu open", async () => {
  const failing = actions({ onDelete: vi.fn(async () => false) });
  const menu = await openMenu(renderMenu(failing));
  fireEvent.click(within(menu).getByRole("button", { name: "Delete view" }));
  expect(failing.onDelete).toHaveBeenCalledOnce();
  await act(async () => {});
  expect(screen.getByRole("dialog", { name: "View options" })).toBe(menu);
  expect(screen.queryByRole("alertdialog")).toBeNull();
  cleanup();

  const props = actions();
  fireEvent.click(within(await openMenu(renderMenu(props))).getByRole("button", { name: "Delete view" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("on a phone the menu is a sheet that takes no focus into the name, with rows a finger tall", async () => {
  window.innerWidth = 400;
  const sheet = await openMenu(renderMenu(actions({ onReset: vi.fn() })));
  const name = nameBox(sheet);
  expect(document.activeElement).not.toBe(name);
  expect(sheet.contains(document.activeElement)).toBe(true);
  for (const label of ["Reset changes", "Save as new view", "Delete view"]) {
    expect(within(sheet).getByRole("button", { name: label }).className).toContain("min-h-picker-item-phone");
  }
});
