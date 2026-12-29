import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { Command, CommandItem, CommandList } from "@/components/ui/command";
import { expect, test, vi } from "vitest";
import { ResponsiveDialog } from "../ResponsiveDialog";
import { PickerSurface, useSheetPages, useSurfaceTurn } from "./PickerSurface";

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
    expect(screen.getByRole("dialog", { name: "City" }).getAttribute("data-slot")).toBe("test-picker");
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
    expect(screen.getByRole("dialog", { name: "City" }).getAttribute("data-slot")).toBe("test-picker");
  }),
);

function ListPicker() {
  const [open, setOpen] = useState(false);
  const [city, setCity] = useState("Haifa");
  return (
    <PickerSurface open={open} onOpenChange={setOpen} title="City" slot="test-picker" trigger={<button type="button">{city}</button>}>
      {() => (
        <Command>
          <CommandList>
            {["Haifa", "Tel Aviv"].map((name) => (
              <CommandItem
                key={name}
                value={name}
                onSelect={() => {
                  setCity(name);
                  setOpen(false);
                }}
              >
                {name}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      )}
    </PickerSurface>
  );
}

test(
  "a picker with no search box is used from the keyboard: its list takes focus, arrows move and Enter picks",
  withWidth(1024, async () => {
    renderIn(ListPicker);
    fireEvent.click(await screen.findByRole("button", { name: "Haifa" }));

    const list = await screen.findByRole("listbox");
    expect(document.activeElement).toBe(list);
    fireEvent.keyDown(list, { key: "ArrowDown" });
    fireEvent.keyDown(list, { key: "Enter" });

    expect(await screen.findByRole("button", { name: "Tel Aviv" })).toBeDefined();
  }),
);

function TabPicker() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <PickerSurface open={open} onOpenChange={setOpen} title="City" slot="test-picker" trigger={<button type="button">Pick</button>}>
        {() => (
          <>
            <button type="button">First</button>
            <button type="button">Last</button>
          </>
        )}
      </PickerSurface>
      <button type="button">After</button>
    </>
  );
}

test(
  "Tab past the popover's ends closes it: Shift+Tab back to the trigger, Tab on to what follows it",
  withWidth(1024, async () => {
    renderIn(TabPicker);
    const trigger = await screen.findByRole("button", { name: "Pick" });
    fireEvent.click(trigger);
    const first = await screen.findByRole("button", { name: "First" });
    act(() => first.focus());
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "City" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(trigger));

    fireEvent.click(trigger);
    const last = await screen.findByRole("button", { name: "Last" });
    act(() => last.focus());
    fireEvent.keyDown(last, { key: "Tab" });

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "City" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "After" })));
  }),
);

test(
  "Tab between the popover's own stops leaves it open",
  withWidth(1024, async () => {
    renderIn(TabPicker);
    fireEvent.click(await screen.findByRole("button", { name: "Pick" }));
    const first = await screen.findByRole("button", { name: "First" });
    act(() => first.focus());
    fireEvent.keyDown(first, { key: "Tab" });

    expect(screen.getByRole("dialog", { name: "City" })).toBeDefined();
  }),
);

function Pages() {
  const pages = useSheetPages();
  const [second, setSecond] = useState(false);
  return (
    <button type="button" onClick={() => pages?.turn(() => setSecond(true))}>
      {second ? "Second page" : "First page"}
    </button>
  );
}

function PagedPicker() {
  const [open, setOpen] = useState(false);
  return (
    <PickerSurface open={open} onOpenChange={setOpen} title="City" slot="test-picker" trigger={<button type="button">Pick</button>}>
      {() => <Pages />}
    </PickerSurface>
  );
}

test(
  "a phone picker sheet holds its tallest height through the sheet's own hold, and a page turn sizes it to the new page",
  withWidth(500, async () => {
    const callbacks: ((entries: ResizeObserverEntry[]) => void)[] = [];
    const Observer = window.ResizeObserver;
    window.ResizeObserver = class {
      constructor(callback: (entries: ResizeObserverEntry[]) => void) {
        callbacks.push(callback);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    try {
      renderIn(PagedPicker);
      fireEvent.click(await screen.findByRole("button", { name: "Pick" }));
      const sheet = await screen.findByRole("dialog", { name: "City" });
      let height = 420;
      sheet.getBoundingClientRect = () => new DOMRect(0, 0, 0, height);
      const resized = () => {
        for (const callback of callbacks) callback([]);
      };

      resized();
      height = 300;
      resized();
      expect(sheet.style.getPropertyValue("--held-height")).toBe("420px");
      fireEvent.click(within(sheet).getByRole("button", { name: "First page" }));
      expect(within(sheet).getByRole("button", { name: "Second page" })).toBeDefined();
      expect(sheet.style.getPropertyValue("--held-height")).toBe("300px");
    } finally {
      window.ResizeObserver = Observer;
    }
  }),
);

function Anchored() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" ref={setAnchor}>
        Opener
      </button>
      <button type="button" onClick={() => setOpen(true)}>
        Later
      </button>
      {anchor && (
        <PickerSurface open={open} onOpenChange={setOpen} title="Color" slot="test-picker" anchor={anchor}>
          {() => (
            <button type="button" onClick={() => setOpen(false)}>
              Red
            </button>
          )}
        </PickerSurface>
      )}
    </>
  );
}

test(
  "opened at an anchor, the popover gives focus back to the anchor, not to what opened it last",
  withWidth(1024, async () => {
    renderIn(Anchored);
    fireEvent.click(await screen.findByRole("button", { name: "Later" }));
    fireEvent.click(await within(await screen.findByRole("dialog", { name: "Color" })).findByRole("button", { name: "Red" }));

    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Color" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Opener" })));
  }),
);

function TurningPopover() {
  const [open, setOpen] = useState(false);
  return (
    <PickerSurface open={open} onOpenChange={setOpen} title="City" slot="test-picker" trigger={<button type="button">Pick</button>}>
      {() => <TurnContent />}
    </PickerSurface>
  );
}

function TurnContent() {
  const turn = useSurfaceTurn();
  const [second, setSecond] = useState(false);
  return (
    <button type="button" onClick={() => turn(() => setSecond((was) => !was))}>
      {second ? "Second view" : "First view"}
    </button>
  );
}

test(
  "on desktop a popover page turn slides the popover height",
  withWidth(1024, async () => {
    const animate = vi.fn((_keyframes: Record<string, string[]>) => ({ cancel: vi.fn(), pause: vi.fn(), addEventListener: vi.fn(), startTime: null }));
    Object.defineProperty(HTMLElement.prototype, "animate", { configurable: true, value: animate });
    try {
      renderIn(TurningPopover);
      fireEvent.click(await screen.findByRole("button", { name: "Pick" }));
      const popover = await screen.findByRole("dialog", { name: "City" });
      popover.getBoundingClientRect = () => DOMRect.fromRect({ width: 240, height: popover.textContent?.includes("Second view") ? 280 : 120 });

      fireEvent.click(within(popover).getByRole("button", { name: "First view" }));

      expect(within(popover).getByRole("button", { name: "Second view" })).toBeDefined();
      expect(animate).toHaveBeenCalledTimes(1);
      expect(animate.mock.calls[0]?.[0]).toMatchObject({ height: ["120px", "280px"] });
    } finally {
      Reflect.deleteProperty(HTMLElement.prototype, "animate");
    }
  }),
);
