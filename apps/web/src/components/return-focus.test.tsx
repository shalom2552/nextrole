import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test } from "vitest";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "./ConfirmDialog";

function Confirm({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <ConfirmDialog open={open} title="Delete it?" body="It is gone for good." confirmLabel="Delete" onConfirm={onClose} onCancel={onClose} />;
}

function FromButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Delete
      </button>
      <Confirm open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function FromMenu() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger>More actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => setOpen(true)}>Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Confirm open={open} onClose={() => setOpen(false)} />
    </>
  );
}

test("closing a dialog opened from a button with no Radix trigger puts focus back on that button", async () => {
  render(<FromButton />);
  const opener = screen.getByRole("button", { name: "Delete" });
  opener.focus();
  fireEvent.click(opener);
  fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
  await waitFor(() => expect(document.activeElement).toBe(opener));
});

test("closing a dialog opened from a menu item puts focus on the button that opened the menu", async () => {
  render(<FromMenu />);
  const trigger = screen.getByRole("button", { name: "More actions" });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
  const item = await screen.findByRole("menuitem", { name: "Delete" });
  item.focus();
  fireEvent.click(item);
  await screen.findByRole("alertdialog");
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});
