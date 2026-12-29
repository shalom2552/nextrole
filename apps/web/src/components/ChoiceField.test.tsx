import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { ChoicePicker } from "./ChoiceField";
import { ConfirmDialog } from "./ConfirmDialog";
import { PickerTrigger } from "./picker/PickerTrigger";
import { ResponsiveDialog } from "./ResponsiveDialog";

const choices = [
  { value: "engineer", label: "Engineer" },
  { value: "manager", label: "Manager" },
];

function Deleting() {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <ResponsiveDialog open onOpenChange={() => {}} title="Roles">
      <ConfirmDialog open title="Delete Recruiter?" confirmLabel="Delete" confirmDisabled={!chosen} onConfirm={() => {}} onCancel={() => {}}>
        <ChoicePicker
          label="Replacement"
          value={chosen}
          choices={choices}
          onPick={setChosen}
          trigger={(open) => <PickerTrigger role="combobox" aria-label="Replacement" aria-expanded={open} text={choices.find((choice) => choice.value === chosen)?.label} placeholder="Choose" />}
        />
      </ConfirmDialog>
    </ResponsiveDialog>
  );
}

test("on a phone a choice inside a confirm dialog over a sheet opens above the dialog, and the sheet keeps its view", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 500;
  try {
    const router = createRouter({ routeTree: createRootRoute({ component: Deleting }), history: createMemoryHistory() });
    render(<RouterProvider router={router} />);
    const dialog = await screen.findByRole("alertdialog", { name: "Delete Recruiter?" });
    const sheet = document.querySelector("[data-slot=drawer-content]") as HTMLElement;

    fireEvent.click(within(dialog).getByRole("combobox", { name: "Replacement" }));
    const manager = await screen.findByRole("option", { name: "Manager" });
    expect(sheet.contains(manager)).toBe(false);
    expect(sheet.querySelector("h2")?.textContent).toBe("Roles");
    fireEvent.click(manager);

    await waitFor(() => expect(within(dialog).getByRole("combobox", { name: "Replacement" }).textContent).toContain("Manager"));
    expect(within(dialog).getByRole("button", { name: "Delete" })).toHaveProperty("disabled", false);
    expect(sheet.querySelector("h2")?.textContent).toBe("Roles");
  } finally {
    window.innerWidth = desktopWidth;
  }
});

test("a footer action runs only once the menu has closed, so the menu never shows without its field", async () => {
  let menuOpenOnAction: boolean | undefined;
  render(
    <ChoicePicker
      label="List"
      value={null}
      choices={choices}
      footer={{
        label: "Footer Action",
        onSelect: () => {
          menuOpenOnAction = screen.queryByRole("option", { name: "Engineer" }) !== null;
        },
      }}
      onPick={() => {}}
      trigger={(open) => <PickerTrigger role="combobox" aria-label="List" aria-expanded={open} text={undefined} placeholder="Choose" />}
    />,
  );

  fireEvent.click(screen.getByRole("combobox", { name: "List" }));
  fireEvent.click(await screen.findByRole("button", { name: "Footer Action" }));

  await waitFor(() => expect(menuOpenOnAction).toBe(false));
});
