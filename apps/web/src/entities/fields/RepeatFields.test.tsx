import { copy, dayOfTimes, type FieldOfKind, formatWeekdayOf, monthAfter, noteType, type Reminder, readReminder, settingDefaults } from "@nextrole/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { browserTimeZone } from "../../api/client";
import { ResponsiveDialog } from "../../components/ResponsiveDialog";
import { EntityInlineField } from "../EntityInlineField";
import { RepeatFields } from "./RepeatFields";

const field = noteType.fields.find((candidate) => candidate.kind === "reminder") as FieldOfKind<"reminder">;
const words = copy.records.notes;
const repeats = copy.optionLists.fixed.repeats;
const dec3 = new Date(2026, 11, 3).toISOString();
const once = { at: dec3, timed: false, repeat: "never", days: [], anchor: null };
const thursday = 4;

function Saved({ initial, onSave }: { initial: unknown; onSave: (value: unknown) => Promise<null> }) {
  const [value, setValue] = useState(initial);
  return (
    <EntityInlineField
      type={noteType}
      id="reminder"
      field={field}
      value={value}
      values={{ title: "Pay rent", state: "open", reminder: value }}
      onSave={async (_, next) => {
        setValue(next);
        return onSave(next);
      }}
    />
  );
}

function renderRepeat(value: unknown, weekStart: "monday" | "sunday" = "monday") {
  const onSave = vi.fn(async (_value: unknown) => null);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } } });
  client.setQueryData(["settings"], { ...settingDefaults, weekStart });
  const view = render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <Saved initial={value} onSave={onSave} />
        <button type="button">Elsewhere</button>
      </TooltipProvider>
    </QueryClientProvider>,
  );
  return { onSave, unmount: view.unmount };
}

const row = () => screen.getByRole("button", { name: new RegExp(`^${words.repeat}`) });
const fold = () => fireEvent.click(row());
const well = () => screen.getByRole("group", { name: words.repeat });
const unit = (name: string) => within(well()).getByRole("radio", { name });
const day = (weekday: number) => within(well()).getByRole("button", { name: formatWeekdayOf(weekday, "long") });
const more = (things: string) => within(well()).getByRole("button", { name: `More ${things}` });
const fewer = (things: string) => within(well()).getByRole("button", { name: `Fewer ${things}` });
const ends = () => within(well()).getByRole("radiogroup", { name: words.ends });
const endChoice = (name: string) => within(ends()).getByRole("radio", { name });

async function endWith(name: string) {
  fireEvent.click(endChoice(name));
  await waitFor(() => expect(endChoice(name).getAttribute("aria-checked")).toBe("true"));
}

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

test("closed, the trigger shows the repeat label, and opens a labelled popover", () => {
  renderRepeat({ ...once, repeat: "weekly", days: [1, 3], every: 2, until: "2027-01-30" });
  expect(row().getAttribute("aria-expanded")).toBe("false");
  expect(row().textContent).toBe("Every 2 weeks");
  expect(screen.queryByRole("group", { name: words.repeat })).toBeNull();

  fold();
  expect(row().getAttribute("aria-expanded")).toBe("true");
  expect(unit(repeats.weekly).getAttribute("aria-checked")).toBe("true");
  expect((within(well()).getByRole("textbox", { name: words.every }) as HTMLTextAreaElement).value).toBe("2");
});

test("a rule that does not repeat reads muted, and its surface still offers the units", () => {
  renderRepeat(once);
  expect(row().textContent).toBe(repeats.never);
  expect(row().querySelector("[data-placeholder]")).not.toBeNull();
  fold();
  expect(unit(repeats.never).getAttribute("aria-checked")).toBe("true");
  expect(within(well()).queryByRole("radiogroup", { name: words.ends })).toBeNull();
});

test("each change shows at once in the row's words, and nothing is written until the well folds; then one write holds them all", async () => {
  const { onSave } = renderRepeat(once);
  fold();
  fireEvent.click(unit(repeats.weekly));
  expect(row().textContent).toBe(repeats.weekly);
  fireEvent.click(more("Weeks"));
  fireEvent.click(day(1));
  fireEvent.click(day(thursday));
  expect(row().textContent).toBe("Every 2 weeks");
  await act(async () => {});
  expect(onSave).not.toHaveBeenCalled();

  fold();
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  expect(onSave).toHaveBeenCalledWith({ ...once, at: "2026-12-07T00:00:00.000Z", repeat: "weekly", days: [1], every: 2 });
});

test("weekdays that leave out the start day move it to the first chosen one on or after it, and After counts from there", async () => {
  const { onSave } = renderRepeat(once);
  fold();
  fireEvent.click(unit(repeats.weekly));
  fireEvent.click(more("Weeks"));
  fireEvent.click(day(1));
  fireEvent.click(day(3));
  fireEvent.click(day(thursday));
  await endWith(words.endings.after);
  for (let n = 0; n < 6; n++) fireEvent.click(fewer("Times"));

  fold();
  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ ...once, at: "2026-12-07T00:00:00.000Z", repeat: "weekly", days: [1, 3], every: 2, until: "2026-12-23" }));
});

test("arrow keys through the units and stepper presses write nothing until the well folds", async () => {
  const { onSave } = renderRepeat({ ...once, repeat: "daily" });
  fold();
  act(() => unit(repeats.daily).focus());
  fireEvent.keyDown(unit(repeats.daily), { key: "ArrowRight" });
  fireEvent.keyDown(unit(repeats.weekly), { key: "ArrowRight" });
  fireEvent.click(more("Months"));
  fireEvent.click(more("Months"));
  fireEvent.click(fewer("Months"));
  await act(async () => {});
  expect(onSave).not.toHaveBeenCalled();
  fold();
  await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
  expect(onSave).toHaveBeenCalledWith({ ...once, repeat: "monthly", every: 2 });
});

test("no write when the rule ends as it began, or the well only opened and folded", async () => {
  const { onSave } = renderRepeat({ ...once, repeat: "weekly" });
  fold();
  fold();
  fold();
  fireEvent.click(day(1));
  fireEvent.click(day(1));
  fireEvent.click(unit(repeats.daily));
  fireEvent.click(unit(repeats.weekly));
  fold();
  await act(async () => {});
  expect(onSave).not.toHaveBeenCalled();
});

test("the stepper keeps Every from 1 to 99, and a typed number shows at once", async () => {
  const { onSave } = renderRepeat({ ...once, repeat: "daily" });
  fold();
  expect((fewer("Days") as HTMLButtonElement).disabled).toBe(true);
  const every = within(well()).getByRole("textbox", { name: words.every }) as HTMLTextAreaElement;
  expect(every.inputMode).toBe("numeric");
  fireEvent.change(every, { target: { value: "99" } });
  expect((more("Days") as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(every, { target: { value: "100" } });
  expect(every.getAttribute("aria-invalid")).toBe("true");
  expect(row().textContent).toContain("Every 99 days");
  fireEvent.change(every, { target: { value: "3" } });
  fireEvent.keyDown(every, { key: "ArrowUp" });
  expect(row().textContent).toContain("Every 4 days");
  fold();
  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ ...once, repeat: "daily", every: 4 }));
});

test("Ends After starts at 10 times, and saves the day of the 10th time as the end day, which reads back as On Date", async () => {
  const weekly = { ...once, repeat: "weekly", every: 2 };
  const { onSave } = renderRepeat(weekly);
  fold();
  expect(endChoice(words.endings.never).getAttribute("aria-checked")).toBe("true");
  await endWith(words.endings.after);
  expect((within(well()).getByRole("textbox", { name: words.timesLabel }) as HTMLTextAreaElement).value).toBe("10");
  fireEvent.click(fewer("Times"));
  const until = dayOfTimes(readReminder(weekly) as Reminder, 9, browserTimeZone(), "monday");

  fold();
  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ ...weekly, until }));
  fold();
  expect(endChoice(words.endings.on).getAttribute("aria-checked")).toBe("true");
  expect((within(well()).getByLabelText(words.endDay) as HTMLInputElement).value).toBe(until);
});

test("Ends On Date starts a month after the start day, and Never takes the end away again", async () => {
  const daily = { ...once, repeat: "daily" };
  const { onSave } = renderRepeat(daily);
  fold();
  await endWith(words.endings.on);
  const box = within(well()).getByLabelText(words.endDay) as HTMLInputElement;
  expect(box.value).toBe(monthAfter("2026-12-03"));
  expect(box.min).toBe("2026-12-03");
  fold();
  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ ...daily, until: "2027-01-03" }));

  fold();
  await endWith(words.endings.never);
  fold();
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(daily));
  expect(onSave).toHaveBeenCalledTimes(2);
});

describe.each([
  ["the popover", desktopWidth],
  ["the phone's well", 500],
])("%s", (_, width) => {
  beforeEach(() => {
    window.innerWidth = width;
  });

  test("Escape drops the changes, closes it and gives focus back to the row", async () => {
    const { onSave } = renderRepeat(once);
    fold();
    fireEvent.click(unit(repeats.daily));
    fireEvent.keyDown(unit(repeats.daily), { key: "Escape" });
    await waitFor(() => expect(row().getAttribute("aria-expanded")).toBe("false"));
    await waitFor(() => expect(document.activeElement).toBe(row()));
    expect(row().textContent).toContain(repeats.never);
    await act(async () => {});
    expect(onSave).not.toHaveBeenCalled();
  });

  test("focus moving out closes it and writes the changes once", async () => {
    const { onSave } = renderRepeat(once);
    fold();
    act(() => unit(repeats.never).focus());
    fireEvent.click(unit(repeats.monthly));
    act(() => unit(repeats.monthly).focus());
    act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());
    await waitFor(() => expect(row().getAttribute("aria-expanded")).toBe("false"));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ ...once, repeat: "monthly" });
  });

  test("a press outside closes it and writes the changes once", async () => {
    const { onSave } = renderRepeat(once);
    fold();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    fireEvent.click(unit(repeats.daily));
    const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
    fireEvent.pointerDown(elsewhere, { button: 0 });
    fireEvent.click(elsewhere);
    await waitFor(() => expect(row().getAttribute("aria-expanded")).toBe("false"));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ ...once, repeat: "daily" });
  });
});

test("presses and focus inside the popover and its Ends choices keep it open and write nothing", async () => {
  const { onSave } = renderRepeat({ ...once, repeat: "weekly" });
  fold();
  fireEvent.pointerDown(day(1));
  fireEvent.click(day(1));
  act(() => day(1).focus());
  act(() => more("Weeks").focus());
  fireEvent.pointerDown(more("Weeks"));
  fireEvent.click(more("Weeks"));
  await endWith(words.endings.after);
  await act(async () => {});
  expect(row().getAttribute("aria-expanded")).toBe("true");
  expect(onSave).not.toHaveBeenCalled();
});

test("leaving the well with nothing changed writes nothing", async () => {
  const { onSave, unmount } = renderRepeat({ ...once, repeat: "weekly" });
  fold();
  act(() => unit(repeats.weekly).focus());
  act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());
  await waitFor(() => expect(row().getAttribute("aria-expanded")).toBe("false"));
  fold();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
  fireEvent.pointerDown(elsewhere, { button: 0 });
  fireEvent.click(elsewhere);
  await waitFor(() => expect(row().getAttribute("aria-expanded")).toBe("false"));
  fold();
  unmount();
  expect(onSave).not.toHaveBeenCalled();
});

test("the surface closing writes the changes once", () => {
  const { onSave, unmount } = renderRepeat(once);
  fold();
  fireEvent.click(unit(repeats.monthly));
  unmount();
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenCalledWith({ ...once, repeat: "monthly" });
});

test.each([
  ["monday", [1, 2, 3, 4, 5, 6, 0]],
  ["sunday", [0, 1, 2, 3, 4, 5, 6]],
] as const)("the day chips start the week on %s, as Settings say", (weekStart, order) => {
  renderRepeat({ ...once, repeat: "weekly" }, weekStart);
  fold();
  const chips = within(within(well()).getByRole("group", { name: words.days })).getAllByRole("button");
  expect(chips.map((chip) => chip.getAttribute("aria-label"))).toEqual(order.map((weekday) => formatWeekdayOf(weekday, "long")));
  expect(chips.map((chip) => chip.textContent)).toEqual(order.map((weekday) => formatWeekdayOf(weekday, "short")));
  expect(day(thursday).getAttribute("aria-pressed")).toBe("true");
});

test.each([repeats.daily, repeats.monthly])("%s shows the start day as a Starts row; Weekly shows the day chips there instead", (name) => {
  renderRepeat({ ...once, repeat: "weekly" });
  fold();
  expect(within(well()).queryByText(words.starts)).toBeNull();
  fireEvent.click(unit(name));
  expect(within(well()).getByText(words.starts).nextElementSibling?.textContent).toBe("Thu, Dec 3");
});

test("the last chosen day cannot be turned off", () => {
  renderRepeat({ ...once, repeat: "weekly" });
  fold();
  fireEvent.click(day(thursday));
  expect(day(thursday).getAttribute("aria-pressed")).toBe("true");
});

test("turning the card off while the popover holds changes writes only the off", async () => {
  const { onSave } = renderRepeat(once);
  fold();
  fireEvent.click(unit(repeats.daily));
  const toggle = screen.getByRole("switch", { name: field.label });
  fireEvent.pointerDown(toggle);
  fireEvent.click(toggle);
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(null));
  await act(async () => {});
  expect(onSave).toHaveBeenCalledTimes(1);
});

test.each([
  ["popover", desktopWidth],
  ["phone's well", 500],
])("a press on the card's switch that does not turn it off keeps the %s open with its changes", async (_, width) => {
  window.innerWidth = width;
  const { onSave } = renderRepeat(once);
  fold();
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  fireEvent.click(unit(repeats.daily));
  const toggle = screen.getByRole("switch", { name: field.label });
  fireEvent.pointerDown(toggle);
  act(() => toggle.focus());
  fireEvent.pointerUp(document.body);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(row().getAttribute("aria-expanded")).toBe("true");

  fold();
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(onSave).toHaveBeenCalledWith({ ...once, repeat: "daily" });
});

test("opened for a mouse, the popover starts on the chosen unit", async () => {
  renderRepeat({ ...once, repeat: "weekly" });
  fold();
  await waitFor(() => expect(document.activeElement).toBe(unit(repeats.weekly)));
});

test("on a phone inside a sheet opening and closing Repeat releases the tall height so the sheet shrinks back", async () => {
  window.innerWidth = 500;
  const onSave = vi.fn();
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } } });
  client.setQueryData(["settings"], { ...settingDefaults, weekStart: "monday" });
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <QueryClientProvider client={client}>
          <TooltipProvider>
            <ResponsiveDialog open onOpenChange={() => {}} title="Block">
              <RepeatFields id="block-repeat" name="block-repeat" reminder={readReminder(once) as Reminder} property onSave={onSave} />
            </ResponsiveDialog>
          </TooltipProvider>
        </QueryClientProvider>
      ),
    }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router} />);

  const observers: ResizeObserverCallback[] = [];
  const OriginalResizeObserver = globalThis.ResizeObserver;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      callback: ResizeObserverCallback;
      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
        observers.push(callback);
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const fireResize = () => {
    for (const cb of observers) cb([], {} as ResizeObserver);
  };
  try {
    const sheet = await screen.findByRole("dialog", { name: "Block" });
    let height = 420;
    sheet.getBoundingClientRect = () => new DOMRect(0, 0, 0, height);
    const trigger = within(sheet).getByRole("button", { name: new RegExp(`^${words.repeat}`) });

    fireEvent.click(trigger);
    height = 640;
    act(() => fireResize());
    expect(sheet.style.getPropertyValue("--held-height")).toBe("");
    fireEvent.click(within(sheet).getByRole("radio", { name: repeats.weekly }));

    height = 420;
    fireEvent.click(trigger);
    await waitFor(() => expect(sheet.style.getPropertyValue("--held-height")).toBe("420px"));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ ...once, repeat: "weekly" });
  } finally {
    vi.stubGlobal("ResizeObserver", OriginalResizeObserver);
  }
});

test("the row keeps the new words while the save is on its way, sends it once, and shows the saved rule again if it fails", async () => {
  let answer = () => {};
  const onSave = vi.fn(
    () =>
      new Promise<void>((done) => {
        answer = done;
      }),
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } } });
  client.setQueryData(["settings"], { ...settingDefaults, weekStart: "monday" });
  const view = render(
    <QueryClientProvider client={client}>
      <TooltipProvider>
        <RepeatFields id="block-repeat" name="block-repeat" reminder={readReminder(once) as Reminder} property onSave={onSave} />
      </TooltipProvider>
    </QueryClientProvider>,
  );
  fold();
  fireEvent.click(unit(repeats.weekly));
  fold();
  expect(row().textContent).toBe(repeats.weekly);

  await act(async () => answer());
  expect(row().textContent).toBe(repeats.never);
  view.unmount();
  expect(onSave).toHaveBeenCalledTimes(1);
});
