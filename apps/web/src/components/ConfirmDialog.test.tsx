import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { ConfirmDialog } from "./ConfirmDialog";
import { ResponsiveDialog, useDialogStack } from "./ResponsiveDialog";

function Asking({ onConfirm, onCancel }: { onConfirm: () => void; onCancel: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <input aria-label="Name" />
      <button type="button" onClick={() => setOpen(true)}>
        Back
      </button>
      <ConfirmDialog
        open={open}
        title="Discard unsaved changes?"
        body="Your edits haven't been saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        purpose="discard"
        cancelToField
        onConfirm={() => {
          onConfirm();
          setOpen(false);
        }}
        onCancel={() => {
          onCancel();
          setOpen(false);
        }}
      />
    </>
  );
}

async function ask() {
  const handlers = { onConfirm: vi.fn(), onCancel: vi.fn() };
  render(<Asking {...handlers} />);
  const field = screen.getByRole("textbox", { name: "Name" });
  const back = screen.getByRole("button", { name: "Back" });
  field.focus();
  fireEvent.pointerDown(back, { button: 0, ctrlKey: false, pointerType: "mouse" });
  back.focus();
  fireEvent.click(back);
  return { ...handlers, field, back, dialog: await screen.findByRole("alertdialog") };
}

async function closed() {
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
}

test("confirming runs only the confirm, and focus goes back to the opener, not the field", async () => {
  const { onConfirm, onCancel, back, dialog } = await ask();

  fireEvent.click(within(dialog).getByRole("button", { name: "Discard" }));
  await closed();

  expect(onConfirm).toHaveBeenCalledTimes(1);
  expect(onCancel).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toBe(back));
});

test("the cancel button runs only the cancel, once, and goes back into the field", async () => {
  const { onConfirm, onCancel, field, dialog } = await ask();

  fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));
  await closed();

  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onConfirm).not.toHaveBeenCalled();
  await waitFor(() => expect(document.activeElement).toBe(field));
});

test("Escape cancels", async () => {
  const { onConfirm, onCancel, dialog } = await ask();

  fireEvent.keyDown(dialog, { key: "Escape" });
  await closed();

  expect(onCancel).toHaveBeenCalledTimes(1);
  expect(onConfirm).not.toHaveBeenCalled();
});

test("the two buttons share the row on a phone", async () => {
  const { dialog } = await ask();

  expect(within(dialog).getByRole("button", { name: "Discard" }).parentElement?.hasAttribute("data-fill-row")).toBe(true);
});

function StackProbe() {
  return <p>{useDialogStack() ? "Pushes onto the sheet" : "Opens on its own"}</p>;
}

test("what it holds cannot push onto a sheet under it, while the sheet itself still can", async () => {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <ResponsiveDialog open onOpenChange={() => {}} title="Roles">
          <StackProbe />
          <ConfirmDialog open title="Delete Recruiter?" confirmLabel="Delete" onConfirm={() => {}} onCancel={() => {}}>
            <StackProbe />
          </ConfirmDialog>
        </ResponsiveDialog>
      ),
    }),
    history: createMemoryHistory(),
  });
  render(<RouterProvider router={router} />);

  const dialog = await screen.findByRole("alertdialog");
  expect(within(dialog).getByText("Opens on its own")).toBeDefined();
  expect(document.querySelector("[data-slot=dialog-content]")?.textContent).toContain("Pushes onto the sheet");
});
