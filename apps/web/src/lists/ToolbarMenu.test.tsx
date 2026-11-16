import { defaultListState, listFieldsOf, organizationType, resolveEntityType } from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FunnelIcon } from "lucide-react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DisplayButton, type ToolbarMenu, ToolbarMenuButton, type ToolbarMenuProps } from "./ToolbarMenu";

const fields = listFieldsOf(resolveEntityType(organizationType, []));
const state = defaultListState(organizationType);
const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

function StubBody({ touch }: ToolbarMenuProps) {
  return <p>{touch ? "Rows for a finger" : "Rows for a pointer"}</p>;
}

function SecondBody() {
  return <button type="button">Second</button>;
}

// Stands for a later entry, such as Filter, to show what any menu gets from the toolbar.
function stubMenu(display: boolean): ToolbarMenu {
  return { id: "stub", title: "Filter", display, face: () => ({ icon: FunnelIcon, text: "Filter", name: "Filter", value: "None" }), changed: () => null, Body: StubBody };
}

function renderIn(component: () => React.ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
}

const props = { fields, state, onChange: vi.fn(), context: { options: () => [] } };

test("on a desktop a menu is a labeled button whose body opens in a popover", async () => {
  renderIn(() => <ToolbarMenuButton menu={stubMenu(true)} {...props} touch={false} disabled={false} />);
  const button = await screen.findByRole("button", { name: "Filter" });
  expect(button.textContent).toBe("Filter");
  fireEvent.click(button);

  expect(await screen.findByText("Rows for a pointer")).toBeDefined();
  expect(screen.getByRole("dialog", { name: "Filter" }).getAttribute("data-slot")).toBe("toolbar-menu");
});

test("on a phone a menu of its own is an icon button whose body opens in a sheet with phone rows", async () => {
  window.innerWidth = 400;
  renderIn(() => <ToolbarMenuButton menu={stubMenu(false)} {...props} touch disabled={false} />);
  const button = await screen.findByRole("button", { name: "Filter" });
  expect(button.textContent).toBe("");
  fireEvent.click(button);

  const sheet = await screen.findByRole("dialog", { name: "Filter" });
  expect(within(sheet).getByText("Rows for a finger")).toBeDefined();
});

test("the Display sheet lists its menus with their choices; a tap opens one with phone rows and Back, taking no focus into a box", async () => {
  window.innerWidth = 400;
  const other = { ...stubMenu(true), id: "other", title: "Group", face: () => ({ icon: FunnelIcon, text: "Group", name: "Group by Team", value: "Team" }), Body: SecondBody };
  renderIn(() => <DisplayButton menus={[stubMenu(true), other]} {...props} disabled={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));

  const sheet = await screen.findByRole("dialog", { name: "Display" });
  const row = within(sheet).getByRole("button", { name: "Group by Team" });
  expect(row.textContent).toBe("GroupTeam");
  fireEvent.click(row);

  expect(within(sheet).getByRole("button", { name: "Second" })).not.toBe(document.activeElement);
  expect(document.activeElement).toBe(within(sheet).getByRole("button", { name: "Back" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Back" }));
  expect(document.activeElement).toBe(within(sheet).getByRole("button", { name: "Group by Team" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Filter" }));
  expect(within(sheet).getByText("Rows for a finger")).toBeDefined();
});

test("Escape in a menu of the Display sheet goes back to the list of menus, and the next one closes the sheet", async () => {
  window.innerWidth = 400;
  renderIn(() => <DisplayButton menus={[stubMenu(true)]} {...props} disabled={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));
  const sheet = await screen.findByRole("dialog", { name: "Display" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Filter" }));

  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  expect(within(sheet).getByRole("button", { name: "Filter" })).toBe(document.activeElement);
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  await waitFor(() => expect(sheet.getAttribute("data-state")).toBe("closed"));
});

test("the Display button carries a dot, and its name says what is set, while a menu inside it is set", async () => {
  window.innerWidth = 400;
  const set = { ...stubMenu(true), id: "set", changed: () => "grouped by Team" };
  renderIn(() => (
    <>
      <DisplayButton menus={[stubMenu(true)]} {...props} disabled={false} />
      <DisplayButton menus={[stubMenu(true), set]} {...props} disabled={false} />
    </>
  ));

  const plain = await screen.findByRole("button", { name: "Display" });
  const changed = screen.getByRole("button", { name: "Display, grouped by Team" });
  expect(plain.querySelector("[data-slot=display-cue]")).toBeNull();
  expect(changed.querySelector("[data-slot=display-cue]")).not.toBeNull();
});

function Closing({ close }: ToolbarMenuProps) {
  return (
    <button type="button" onClick={close}>
      Done
    </button>
  );
}

test("a menu's body can close its popover, or in the Display sheet go back to the list of menus", async () => {
  const menu = { ...stubMenu(true), Body: Closing };
  renderIn(() => <ToolbarMenuButton menu={menu} {...props} touch={false} disabled={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Filter" }));
  fireEvent.click(await screen.findByRole("button", { name: "Done" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  cleanup();

  window.innerWidth = 400;
  renderIn(() => <DisplayButton menus={[menu]} {...props} disabled={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));
  const sheet = await screen.findByRole("dialog", { name: "Display" });
  fireEvent.click(within(sheet).getByRole("button", { name: "Filter" }));
  fireEvent.click(within(sheet).getByRole("button", { name: "Done" }));
  expect(within(sheet).getByRole("button", { name: "Filter" })).toBe(document.activeElement);
  expect(screen.getByRole("dialog", { name: "Display" })).toBe(sheet);
});

test("a disabled menu does not open", async () => {
  renderIn(() => <ToolbarMenuButton menu={stubMenu(true)} {...props} touch={false} disabled />);
  const button = await screen.findByRole("button", { name: "Filter" });
  expect(button).toHaveProperty("disabled", true);
  fireEvent.click(button);

  expect(screen.queryByText("Rows for a pointer")).toBeNull();
});
