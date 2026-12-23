import { copy } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useEffect, useState } from "react";
import { expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { fakeResizes, sized } from "./fake-resizes";
import { SidePanelContext } from "./page-parts";
import { DialogViewBody, ResponsiveDialog, useDialogStack, useDialogView } from "./ResponsiveDialog";

function DetailView() {
  const view = useDialogView();
  const [text, setText] = useState("");
  useEffect(() => view.markDirty("detail", text !== ""), [view, text]);
  return (
    <DialogViewBody
      footer={
        <button type="button" onClick={view.close}>
          Save detail
        </button>
      }
    >
      <input aria-label="Detail" value={text} onChange={(event) => setText(event.target.value)} />
    </DialogViewBody>
  );
}

function RootBody() {
  const stack = useDialogStack();
  return (
    <DialogViewBody footer={<button type="button">Create</button>}>
      <input aria-label="Draft" />
      <button type="button" onClick={() => stack?.push({ title: "Detail", content: <DetailView /> })}>
        Open detail
      </button>
    </DialogViewBody>
  );
}

function renderDialog() {
  const onOpenChange = vi.fn();
  const root = createRootRoute({
    component: () => (
      <ResponsiveDialog open onOpenChange={onOpenChange} title="New thing">
        <RootBody />
      </ResponsiveDialog>
    ),
  });
  const router = createRouter({ routeTree: root, history: createMemoryHistory({ initialEntries: ["/"] }) });
  render(<RouterProvider router={router} />);
  return { onOpenChange };
}

async function typeDetail() {
  const dialog = await screen.findByRole("dialog", { name: "New thing" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Open detail" }));
  const detail = within(dialog).getByRole("textbox", { name: "Detail" }) as HTMLInputElement;
  detail.focus();
  fireEvent.change(detail, { target: { value: "draft" } });
  detail.setSelectionRange(0, 0);
  return { detail, back: within(dialog).getByRole("button", { name: copy.common.back }) };
}

async function keepEditing() {
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: copy.common.components.discardChanges.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
}

test("Keep editing after Back was pressed puts focus back in the field being typed in, caret at the end", async () => {
  renderDialog();
  const { detail, back } = await typeDetail();

  fireEvent.pointerDown(back, { button: 0, ctrlKey: false, pointerType: "mouse" });
  back.focus();
  fireEvent.click(back);
  await keepEditing();

  await waitFor(() => expect(document.activeElement).toBe(detail));
  expect(detail.selectionStart).toBe(detail.value.length);
});

test("Keep editing after Back was pressed from the keyboard, away from the field, returns to Back", async () => {
  renderDialog();
  const { back } = await typeDetail();

  back.focus();
  fireEvent.keyDown(back, { key: "Enter" });
  fireEvent.click(back);
  await keepEditing();

  await waitFor(() => expect(document.activeElement).toBe(back));
});

test("a pushed view takes the dialog with a back arrow; back returns to the view below with its draft", async () => {
  renderDialog();
  const dialog = await screen.findByRole("dialog", { name: "New thing" });
  expect(within(dialog).queryByRole("button", { name: copy.common.back })).toBeNull();
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Draft" }), { target: { value: "Globex" } });

  fireEvent.click(within(dialog).getByRole("button", { name: "Open detail" }));

  expect(screen.getByRole("dialog", { name: "Detail" })).toBe(dialog);
  expect(within(dialog).queryByRole("textbox", { name: "Draft" })).toBeNull();
  expect(within(dialog).queryByRole("button", { name: "Create" })).toBeNull();
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.back }));

  expect(screen.getByRole("dialog", { name: "New thing" })).toBe(dialog);
  expect(within(dialog).getByRole("textbox", { name: "Draft" })).toHaveProperty("value", "Globex");
  expect(within(dialog).getByRole("button", { name: "Create" })).toBeDefined();
});

test("going back from a view with unsaved edits asks first", async () => {
  renderDialog();
  const dialog = await screen.findByRole("dialog", { name: "New thing" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Open detail" }));
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Detail" }), { target: { value: "x" } });

  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.back }));
  const confirm = await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title });
  fireEvent.click(within(confirm).getByRole("button", { name: copy.common.components.discardChanges.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(screen.getByRole("dialog", { name: "Detail" })).toBeDefined();
  expect(screen.getByRole("textbox", { name: "Detail" })).toHaveProperty("value", "x");

  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: copy.common.components.discardChanges.confirmButton }));

  expect(await screen.findByRole("dialog", { name: "New thing" })).toBeDefined();
});

test("a view that closes itself returns without asking; Escape goes back, not out", async () => {
  const { onOpenChange } = renderDialog();
  const dialog = await screen.findByRole("dialog", { name: "New thing" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Open detail" }));
  fireEvent.change(within(dialog).getByRole("textbox", { name: "Detail" }), { target: { value: "x" } });

  fireEvent.click(within(dialog).getByRole("button", { name: "Save detail" }));

  expect(screen.getByRole("dialog", { name: "New thing" })).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();

  fireEvent.click(within(dialog).getByRole("button", { name: "Open detail" }));
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Detail" }), { key: "Escape" });

  expect(await screen.findByRole("dialog", { name: "New thing" })).toBeDefined();
  expect(onOpenChange).not.toHaveBeenCalled();
});

function Opener() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      <ResponsiveDialog open={open} onOpenChange={setOpen} title="New thing">
        <RootBody />
      </ResponsiveDialog>
    </>
  );
}

test("each opening starts from a fresh first view", async () => {
  const router = createRouter({
    routeTree: createRootRoute({ component: Opener }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router} />);

  fireEvent.click(await screen.findByRole("button", { name: "Open" }));
  fireEvent.change(await screen.findByRole("textbox", { name: "Draft" }), { target: { value: "Globex" } });
  fireEvent.keyDown(screen.getByRole("textbox", { name: "Draft" }), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  fireEvent.click(screen.getByRole("button", { name: "Open" }));
  expect(await screen.findByRole("textbox", { name: "Draft" })).toHaveProperty("value", "");
});

test("on a phone a sheet keeps the tallest height it reached while its content shrinks, up to the sheet's own cap, and the next opening starts over", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 500;
  const resizes = fakeResizes();
  try {
    const router = createRouter({ routeTree: createRootRoute({ component: Opener }), history: createMemoryHistory({ initialEntries: ["/"] }) });
    render(<RouterProvider router={router} />);
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    const sheet = await screen.findByRole("dialog", { name: "New thing" });
    let height = 420;
    sized(sheet, () => height);

    resizes.resized();
    expect(sheet.style.getPropertyValue("--held-height")).toBe("420px");
    height = 300;
    resizes.resized();
    expect(sheet.style.getPropertyValue("--held-height")).toBe("420px");
    expect(sheet.style.getPropertyValue("min-height")).toContain("var(--spacing-drawer-height)");

    fireEvent.keyDown(within(sheet).getByRole("textbox", { name: "Draft" }), { key: "Escape" });
    await waitFor(() => expect(sheet.getAttribute("data-state")).toBe("closed"));
    fireEvent.click(screen.getByRole("button", { name: "Open", hidden: true }));
    const again = await screen.findByRole("dialog", { name: "New thing" });
    sized(again, () => 200);
    resizes.resized();
    expect(again.style.getPropertyValue("--held-height")).toBe("200px");
  } finally {
    resizes.restore();
    window.innerWidth = desktopWidth;
  }
});

test("on a phone a pushed view and the way back each size the sheet to their own content again", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 500;
  const resizes = fakeResizes();
  try {
    renderDialog();
    const sheet = await screen.findByRole("dialog", { name: "New thing" });
    let height = 420;
    sized(sheet, () => height);
    resizes.resized();

    height = 250;
    fireEvent.click(within(sheet).getByRole("button", { name: "Open detail" }));
    expect(sheet.style.getPropertyValue("--held-height")).toBe("250px");
    height = 380;
    resizes.resized();
    height = 200;
    fireEvent.click(within(sheet).getByRole("button", { name: copy.common.back }));
    expect(sheet.style.getPropertyValue("--held-height")).toBe("200px");
  } finally {
    resizes.restore();
    window.innerWidth = desktopWidth;
  }
});

test("on a phone the footer's buttons share its row: the footer is a fill row", () => {
  render(
    <DialogViewBody
      footer={
        <>
          <button type="button">Cancel</button>
          <button type="button">Add</button>
        </>
      }
    >
      <p>Body</p>
    </DialogViewBody>,
  );

  expect(screen.getByRole("button", { name: "Cancel" }).parentElement).toBe(screen.getByRole("button", { name: "Add" }).parentElement);
  expect(screen.getByRole("button", { name: "Add" }).parentElement?.hasAttribute("data-fill-row")).toBe(true);
});

const docked = { slot: document.createElement("div"), afterClose: vi.fn(), close: () => {} };

function DockedPanel() {
  const [open, setOpen] = useState(true);
  docked.close = () => setOpen(false);
  return (
    <TooltipProvider>
      <SidePanelContext.Provider value={docked.slot}>
        <ResponsiveDialog side routed open={open} onOpenChange={setOpen} title="Panel" afterClose={docked.afterClose}>
          <p>Body</p>
        </ResponsiveDialog>
      </SidePanelContext.Provider>
    </TooltipProvider>
  );
}

test("a side panel docked beside the page runs its after-close step once when it closes, and not on a later draw", async () => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  document.body.append(docked.slot);
  const router = createRouter({ routeTree: createRootRoute({ component: DockedPanel }), history: createMemoryHistory({ initialEntries: ["/"] }) });
  try {
    render(<RouterProvider router={router} />);
    expect(await within(docked.slot).findByText("Body")).toBeDefined();
    expect(docked.afterClose).not.toHaveBeenCalled();

    act(() => docked.close());
    await waitFor(() => expect(docked.afterClose).toHaveBeenCalledTimes(1));
    act(() => docked.close());
    expect(docked.afterClose).toHaveBeenCalledTimes(1);
  } finally {
    window.innerWidth = width;
    docked.slot.remove();
  }
});

test.each([".28s", "280ms"])("on a phone a sheet stays marked as entering for the sheet duration written as %s", async (written) => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 500;
  document.documentElement.style.setProperty("--duration-sheet", written);
  const delays: unknown[] = [];
  const setTimer = window.setTimeout;
  const spy = vi.spyOn(window, "setTimeout").mockImplementation(((handler: TimerHandler, delay?: number, ...rest: unknown[]) => {
    delays.push(delay);
    return setTimer(handler, delay, ...rest);
  }) as typeof window.setTimeout);
  try {
    const router = createRouter({ routeTree: createRootRoute({ component: Opener }), history: createMemoryHistory({ initialEntries: ["/"] }) });
    render(<RouterProvider router={router} />);
    fireEvent.click(await screen.findByRole("button", { name: "Open" }));
    await screen.findByRole("dialog", { name: "New thing" });

    expect(delays).toContain(280);
  } finally {
    spy.mockRestore();
    document.documentElement.removeAttribute("style");
    window.innerWidth = desktopWidth;
  }
});

test("on desktop pushing and popping a dialog view slides the dialog height", async () => {
  const width = window.innerWidth;
  window.innerWidth = 1024;
  const animate = vi.fn((_keyframes: Record<string, string[]>) => ({ cancel: vi.fn(), pause: vi.fn(), addEventListener: vi.fn(), startTime: null }));
  Object.defineProperty(HTMLElement.prototype, "animate", { configurable: true, value: animate });
  try {
    renderDialog();
    const dialog = await screen.findByRole("dialog", { name: "New thing" });
    dialog.getBoundingClientRect = () => DOMRect.fromRect({ width: 400, height: dialog.querySelector('[aria-label="Detail"]') ? 320 : 180 });

    fireEvent.click(within(dialog).getByRole("button", { name: "Open detail" }));
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0]?.[0]).toMatchObject({ height: ["180px", "320px"] });

    fireEvent.click(within(dialog).getByRole("button", { name: copy.common.back }));
    expect(animate).toHaveBeenCalledTimes(2);
    expect(animate.mock.calls[1]?.[0]).toMatchObject({ height: ["320px", "180px"] });
  } finally {
    window.innerWidth = width;
    Reflect.deleteProperty(HTMLElement.prototype, "animate");
  }
});
