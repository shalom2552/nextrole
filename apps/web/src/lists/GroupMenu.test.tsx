import { defaultListState, type ListState, listFieldsOf, organizationType, resolveEntityType } from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { groupMenu } from "./GroupMenu";
import { ToolbarMenuButton } from "./ToolbarMenu";
import type { ListChange } from "./use-list-state";

const fields = listFieldsOf(resolveEntityType(organizationType, []));
const context = { options: () => [] };

function Harness({ onChange, listFields }: { onChange: (patch: Partial<ListState>) => void; listFields: typeof fields }) {
  const [state, setState] = useState<ListState>(defaultListState(organizationType));
  const change = (change: ListChange) =>
    setState((current) => {
      const patch = typeof change === "function" ? change(current) : change;
      onChange(patch);
      return { ...current, ...patch };
    });
  return <ToolbarMenuButton menu={groupMenu} fields={listFields} state={state} onChange={change} context={context} touch={false} disabled={false} />;
}

function renderGroup(listFields = fields, onChange = vi.fn()) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Harness onChange={onChange} listFields={listFields} /> }),
    history: createMemoryHistory(),
  });
  render(
    <TooltipProvider>
      <RouterProvider router={router} />
    </TooltipProvider>,
  );
  return onChange;
}

const groupButton = () => screen.findByRole("button", { name: /^Group/ });

test("groupMenu shows in the Display sheet on a phone", () => {
  expect(groupMenu.display).toBe(true);
});

test("lists no grouping and the groupable fields, no grouping checked", async () => {
  renderGroup();
  fireEvent.click(await groupButton());

  const popover = await screen.findByRole("dialog", { name: "Group" });
  const options = within(within(popover).getByRole("listbox", { name: "Group by" })).getAllByRole("option");
  const groupable = fields.filter((field) => field.grouping !== null).map((field) => field.label);
  expect(groupable.length).toBeGreaterThan(0);
  expect(options.map((option) => option.textContent)).toEqual(["No grouping", ...groupable]);
  expect(options.map((option) => option.getAttribute("aria-checked"))).toEqual(["true", ...groupable.map(() => "false")]);
});

test("a choice sets the group, closes the menu, shows on the button and its name, and no grouping clears it", async () => {
  const onChange = renderGroup();
  const button = await groupButton();
  expect(button.textContent).toBe("Group");
  fireEvent.click(button);
  const field = fields.find((candidate) => candidate.grouping !== null);
  if (!field) throw new Error("no groupable field");
  fireEvent.click(await screen.findByRole("option", { name: field.label }));

  expect(onChange).toHaveBeenLastCalledWith({ group: field.key });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Group" })).toBeNull());
  expect(await groupButton()).toHaveProperty("textContent", `Group: ${field.label}`);
  expect((await groupButton()).getAttribute("aria-label")).toBe(`Group by ${field.label}`);

  fireEvent.click(await groupButton());
  expect((await screen.findByRole("option", { name: field.label })).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(screen.getByRole("option", { name: "No grouping" }));
  expect(onChange).toHaveBeenLastCalledWith({ group: null });
  expect((await groupButton()).textContent).toBe("Group");
});

test("with no groupable field the menu offers only no grouping", async () => {
  renderGroup(fields.map((field) => ({ ...field, grouping: null })));
  fireEvent.click(await groupButton());

  const options = within(await screen.findByRole("listbox", { name: "Group by" })).getAllByRole("option");
  expect(options.map((option) => option.textContent)).toEqual(["No grouping"]);
  expect(options[0]?.getAttribute("aria-checked")).toBe("true");
});
