import { copy } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { expect, test } from "vitest";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ConfirmDialog } from "./ConfirmDialog";
import { ResponsiveDialog } from "./ResponsiveDialog";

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
    <main>
      <input aria-label="Search" />
      <DropdownMenu>
        <DropdownMenuTrigger>More actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => setOpen(true)}>Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Confirm open={open} onClose={() => setOpen(false)} />
    </main>
  );
}

// A press as Safari makes it, and as Radix handles one on a menu trigger: nothing takes focus.
function press(element: Element) {
  fireEvent.pointerDown(element, { button: 0, ctrlKey: false, pointerType: "mouse" });
  fireEvent.click(element);
}

async function closeWithEscape(role: "dialog" | "alertdialog") {
  fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole(role)).toBeNull());
}

test("closing a dialog opened from a button with no Radix trigger puts focus back on that button", async () => {
  render(<FromButton />);
  const opener = screen.getByRole("button", { name: "Delete" });
  opener.focus();
  fireEvent.click(opener);
  fireEvent.click(await screen.findByRole("button", { name: copy.common.cancel }));
  await waitFor(() => expect(document.activeElement).toBe(opener));
});

test("a button pressed without taking focus is still where focus returns", async () => {
  render(<FromButton />);
  const opener = screen.getByRole("button", { name: "Delete" });
  press(opener);
  press(await screen.findByRole("button", { name: copy.common.cancel }));
  await waitFor(() => expect(document.activeElement).toBe(opener));
});

test("closing a dialog opened from a menu item by keyboard puts focus on the button that opened the menu", async () => {
  render(<FromMenu />);
  const trigger = screen.getByRole("button", { name: "More actions" });
  trigger.focus();
  fireEvent.keyDown(trigger, { key: "Enter" });
  const item = await screen.findByRole("menuitem", { name: "Delete" });
  item.focus();
  fireEvent.keyDown(item, { key: "Enter" });
  await screen.findByRole("alertdialog");
  await closeWithEscape("alertdialog");
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

test("a menu opened and chosen from by pointer returns focus to its button, not a field focused before", async () => {
  render(<FromMenu />);
  const search = screen.getByRole("textbox", { name: "Search" });
  search.focus();
  const trigger = screen.getByRole("button", { name: "More actions" });
  fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: "mouse" });
  press(await screen.findByRole("menuitem", { name: "Delete" }));
  await screen.findByRole("alertdialog");
  await closeWithEscape("alertdialog");
  await waitFor(() => expect(document.activeElement).toBe(trigger));
});

function Rows() {
  const [rows, setRows] = useState(["Remote", "Hybrid"]);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <main tabIndex={-1}>
      <input aria-label="Search" />
      {rows.map((row) => (
        <button key={row} type="button" onClick={() => setOpen(row)}>
          {row}
        </button>
      ))}
      <ResponsiveDialog open={open !== null} onOpenChange={(next) => !next && setOpen(null)} title={open ?? ""}>
        <button
          type="button"
          onClick={() => {
            setRows((current) => current.filter((row) => row !== open));
            setOpen(null);
          }}
        >
          Delete list
        </button>
      </ResponsiveDialog>
    </main>
  );
}

test("when the opener is gone, focus goes to the main panel, never to a field focused before", async () => {
  render(<Rows />);
  screen.getByRole("textbox", { name: "Search" }).focus();
  press(screen.getByRole("button", { name: "Remote" }));
  const dialog = await screen.findByRole("dialog", { name: "Remote" });
  press(within(dialog).getByRole("button", { name: "Delete list" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(screen.queryByRole("button", { name: "Remote" })).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("main")));
});

function PickerInDialog() {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [picking, setPicking] = useState(false);
  return (
    <main tabIndex={-1}>
      <button type="button" onClick={() => setOpen(true)}>
        Edit field
      </button>
      <ResponsiveDialog open={open} onOpenChange={setOpen} title="Field">
        <input aria-label="Name" />
        <Popover open={picking} onOpenChange={setPicking}>
          <PopoverTrigger>List</PopoverTrigger>
          <PopoverContent>
            <input aria-label="Search lists" />
            <button
              type="button"
              onClick={() => {
                setPicking(false);
                setConfirming(true);
              }}
            >
              Clear list
            </button>
          </PopoverContent>
        </Popover>
      </ResponsiveDialog>
      <Confirm open={confirming} onClose={() => setConfirming(false)} />
    </main>
  );
}

test("a confirm opened from a picker inside a dialog returns to the picker, and the dialog then to its own opener", async () => {
  render(<PickerInDialog />);
  const opener = screen.getByRole("button", { name: "Edit field" });
  press(opener);
  const dialog = await screen.findByRole("dialog", { name: "Field" });
  within(dialog).getByRole("textbox", { name: "Name" }).focus();
  const picker = within(dialog).getByRole("button", { name: "List" });
  press(picker);
  screen.getByRole("textbox", { name: "Search lists" }).focus();
  press(screen.getByRole("button", { name: "Clear list" }));
  await screen.findByRole("alertdialog");
  await closeWithEscape("alertdialog");
  await waitFor(() => expect(document.activeElement).toBe(picker));

  await closeWithEscape("dialog");
  await waitFor(() => expect(document.activeElement).toBe(opener));
});

test("on Safari, where a click focuses nothing, focus returns to the row pressed, not the one focused before", async () => {
  render(<Rows />);
  screen.getByRole("button", { name: "Remote" }).focus();

  press(screen.getByRole("button", { name: "Hybrid" }));
  await screen.findByRole("dialog", { name: "Hybrid" });
  await closeWithEscape("dialog");

  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Hybrid" })));
});

function FromKey() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === "k" && setOpen(true);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  return (
    <main tabIndex={-1}>
      <Confirm open={open} onClose={() => setOpen(false)} />
    </main>
  );
}

test("a dialog opened by a key while nothing had focus returns focus to the main panel", async () => {
  render(<FromKey />);

  fireEvent.keyDown(document.body, { key: "k" });
  await screen.findByRole("alertdialog");
  await closeWithEscape("alertdialog");

  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("main")));
});
