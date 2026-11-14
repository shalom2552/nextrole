import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { ResponsiveDialog } from "../ResponsiveDialog";
import { PickerSurface } from "./PickerSurface";

function Picker() {
  const [open, setOpen] = useState(false);
  return (
    <PickerSurface open={open} onOpenChange={setOpen} title="City" slot="test-picker" trigger={<button type="button">Pick</button>}>
      {(inSheet) => <p>{inSheet ? "In sheet" : "In popover"}</p>}
    </PickerSurface>
  );
}

function renderIn(component: () => React.ReactElement) {
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(<RouterProvider router={router} />);
}

function withWidth(width: number, run: () => Promise<void>) {
  return async () => {
    const before = window.innerWidth;
    try {
      window.innerWidth = width;
      await run();
    } finally {
      window.innerWidth = before;
    }
  };
}

test(
  "on a desktop the trigger opens a popover marked with the slot",
  withWidth(1024, async () => {
    renderIn(Picker);
    fireEvent.click(await screen.findByRole("button", { name: "Pick" }));

    const content = await screen.findByText("In popover");
    expect(content.closest("[data-slot=test-picker]")).not.toBeNull();
    expect(screen.queryByRole("dialog", { name: "City" })).toBeNull();
  }),
);

test(
  "on a phone the trigger opens a sheet titled by the picker",
  withWidth(500, async () => {
    renderIn(Picker);
    fireEvent.click(await screen.findByRole("button", { name: "Pick" }));

    const sheet = await screen.findByRole("dialog", { name: "City" });
    expect(within(sheet).getByText("In sheet")).toBeDefined();
  }),
);

test(
  "on a phone inside a dialog it stays a popover",
  withWidth(500, async () => {
    renderIn(() => (
      <ResponsiveDialog open onOpenChange={() => {}} title="Form">
        <Picker />
      </ResponsiveDialog>
    ));
    fireEvent.click(await screen.findByRole("button", { name: "Pick" }));

    expect(await screen.findByText("In popover")).toBeDefined();
    expect(screen.queryByRole("dialog", { name: "City" })).toBeNull();
  }),
);
