import { defaultListState, listFieldsOf, organizationType, resolveEntityType } from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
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
  return { id: "stub", title: "Filter", display, face: () => ({ icon: FunnelIcon, text: "Filter", name: "Filter" }), Body: StubBody };
}

function renderIn(component: () => React.ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
}

const props = { fields, state, onChange: vi.fn() };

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

test("the Display sheet holds a section per menu, with phone rows, and takes no focus into them", async () => {
  window.innerWidth = 400;
  const other = { ...stubMenu(true), id: "other", Body: SecondBody };
  renderIn(() => <DisplayButton menus={[stubMenu(true), other]} {...props} disabled={false} />);
  fireEvent.click(await screen.findByRole("button", { name: "Display" }));

  const sheet = await screen.findByRole("dialog", { name: "Display" });
  expect(within(sheet).getByText("Rows for a finger")).toBeDefined();
  expect(within(sheet).getByRole("button", { name: "Second" })).not.toBe(document.activeElement);
});

test("a disabled menu does not open", async () => {
  renderIn(() => <ToolbarMenuButton menu={stubMenu(true)} {...props} touch={false} disabled />);
  const button = await screen.findByRole("button", { name: "Filter" });
  expect(button).toHaveProperty("disabled", true);
  fireEvent.click(button);

  expect(screen.queryByText("Rows for a pointer")).toBeNull();
});
