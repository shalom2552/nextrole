import { copy, type FieldOfKind, formatWeekdayOf, noteType } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { EntityInlineField } from "../EntityInlineField";
import { WithQueries } from "../../test-queries";
import { ReminderCell } from "./cells";
import { formatInstant, formatInstantDay } from "./day";
import { webKindPart } from "./kinds";

const field = noteType.fields.find((candidate) => candidate.kind === "reminder") as FieldOfKind<"reminder">;
const words = copy.records.notes;
const timeLabel = copy.fields.dayTime.timeLabel(field.label);
const localAt = (...parts: [number, number, number, number, number]) => new Date(...parts).toISOString();
const dec3 = localAt(2026, 11, 3, 0, 0);
const dec3At0930 = localAt(2026, 11, 3, 9, 30);
const once = (at: string, timed = false) => ({ at, timed, repeat: "never", days: [], anchor: null });

function Saved({ initial, recordId, onSave }: { initial: unknown; recordId?: string; onSave: (field: unknown, value: unknown) => Promise<null> }) {
  const [value, setValue] = useState(initial);
  return (
    <EntityInlineField
      type={noteType}
      id="reminder"
      recordId={recordId}
      field={field}
      value={value}
      values={{ title: "Pay rent", state: "open", reminder: value }}
      onSave={async (saved, next) => {
        setValue(next);
        return onSave(saved, next);
      }}
    />
  );
}

function renderReminder(value: unknown, recordId?: string) {
  const onSave = vi.fn(async (_field: unknown, _value: unknown) => null);
  render(
    <TooltipProvider>
      <Saved initial={value} recordId={recordId} onSave={onSave} />
      <button type="button">Elsewhere</button>
    </TooltipProvider>,
    { wrapper: WithQueries },
  );
  return onSave;
}

const box = () => screen.getByRole("combobox", { name: field.label });
const openEditor = () => act(() => fireEvent.click(box()));
const date = () => screen.getByLabelText(words.date) as HTMLInputElement;
const time = () => screen.getByLabelText(timeLabel) as HTMLInputElement;
const repeat = (name: string) => screen.getByRole("radio", { name });
const dayToggle = (day: number) => screen.getByRole("button", { name: formatWeekdayOf(day, "long") });
const noDays = () => expect(screen.queryByRole("toolbar", { name: words.days })).toBeNull();
const remove = () => screen.getByRole("button", { name: words.removeReminder });

test("an empty one is Add Reminder; its editor has date, time and Repeat, the ones that need a date disabled, and no days", async () => {
  renderReminder(null);
  expect(box().textContent).toContain(copy.records.page.addFact(field.label));

  openEditor();
  expect(await screen.findByRole("dialog", { name: field.label })).toBeDefined();
  expect(date().value).toBe("");
  expect(time().disabled).toBe(true);
  expect(repeat(copy.optionLists.fixed.repeats.never).hasAttribute("disabled")).toBe(true);
  noDays();
  expect((remove() as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: words.markDone.tooltip })).toBeNull();
});

test("a day typed saves a one-time Reminder when the editor closes, and the box reads it", async () => {
  const onSave = renderReminder(null);
  openEditor();
  fireEvent.change(await screen.findByLabelText(words.date), { target: { value: "2026-12-03" } });
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.keyDown(date(), { key: "Escape" });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, once(dec3)));
  expect(box().textContent).toContain(formatInstantDay(dec3).replace(/, \d{4}$/, ""));
});

test("Weekly saves at once and brings the days, a day toggle saves them, and another Repeat takes the days away", async () => {
  const onSave = renderReminder(once(dec3));
  openEditor();
  await screen.findByRole("dialog", { name: field.label });
  noDays();

  fireEvent.click(repeat(copy.optionLists.fixed.repeats.weekly));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3), repeat: "weekly" }));
  expect(dayToggle(new Date(dec3).getDay()).getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(dayToggle(5));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3), repeat: "weekly", days: [new Date(dec3).getDay(), 5].toSorted() }));

  fireEvent.click(repeat(copy.optionLists.fixed.repeats.daily));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3), repeat: "daily" }));
  noDays();
});

test("a new time keeps the repeat, and Clear Time takes it back to the day", async () => {
  const onSave = renderReminder({ ...once(dec3), repeat: "weekly", days: [1, 3] });
  openEditor();
  fireEvent.change(await screen.findByLabelText(timeLabel), { target: { value: "09:30" } });
  fireEvent.keyDown(time(), { key: "Enter" });
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3At0930, true), repeat: "weekly", days: [1, 3] }));

  fireEvent.click(screen.getByRole("button", { name: copy.records.fields.clear(timeLabel) }));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3), repeat: "weekly", days: [1, 3] }));
});

test("Remove Reminder saves none, closes the editor and gives focus back to the box", async () => {
  const onSave = renderReminder({ ...once(dec3At0930, true), repeat: "daily" });
  openEditor();
  await screen.findByRole("dialog", { name: field.label });
  fireEvent.click(remove());

  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, null));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(box()));
});

test("Mark as Done sits beside the box, not in it, only on a saved record with an open dated Reminder", () => {
  renderReminder(once(dec3), "11111111-1111-4111-8111-111111111111");
  const done = screen.getByRole("button", { name: words.markDone.tooltip });
  expect(box().contains(done)).toBe(false);
  expect(done.closest("[data-slot=reminder]")).toBe(box().closest("[data-slot=reminder]"));
});

test("a list shows the day, and the time when it has one", () => {
  const { rerender, container } = render(<ReminderCell field={field} value={once(dec3)} />);
  expect(container.textContent).toBe(formatInstantDay(dec3));
  rerender(<ReminderCell field={field} value={once(dec3At0930, true)} />);
  expect(container.textContent).toBe(formatInstant(dec3At0930));
  rerender(<ReminderCell field={field} value={null} />);
  expect(container.textContent).toBe("");
});

test("a lost time, repeat, chosen days or whole Reminder is a loss, so it offers Undo", () => {
  const loses = (before: unknown, after: unknown) => webKindPart(field).loses?.(before, after);
  const weekly = { ...once(dec3), repeat: "weekly", days: [0, 3] };
  expect(loses(once(dec3At0930, true), once(dec3))).toBe(true);
  expect(loses({ ...once(dec3), repeat: "weekly" }, once(dec3))).toBe(true);
  expect(loses(once(dec3), null)).toBe(true);
  expect(loses(weekly, { ...once(dec3), repeat: "daily" })).toBe(true);
  expect(loses(weekly, { ...weekly, days: [0] })).toBe(true);
  expect(loses(weekly, { ...weekly, days: [0, 3, 5] })).toBe(false);
  expect(loses({ ...once(dec3), repeat: "weekly" }, { ...once(dec3), repeat: "daily" })).toBe(false);
  expect(loses(once(dec3), { ...once(dec3), repeat: "daily" })).toBe(false);
  expect(loses(null, once(dec3))).toBe(false);
});

function inSheet(run: () => Promise<void>) {
  return async () => {
    const desktopWidth = window.innerWidth;
    window.innerWidth = 500;
    try {
      await run();
    } finally {
      window.innerWidth = desktopWidth;
    }
  };
}

const dec10 = localAt(2026, 11, 10, 0, 0);

test(
  "in the sheet, a year typed digit by digit is one write when the editor closes",
  inSheet(async () => {
    const onSave = renderReminder(once(dec3));
    openEditor();
    const box = await screen.findByLabelText(words.date);
    for (const value of ["0002-12-10", "0020-12-10", "0202-12-10", "2026-12-10"]) {
      fireEvent.keyDown(box, { key: value.at(3) });
      fireEvent.change(box, { target: { value } });
    }
    expect(onSave).not.toHaveBeenCalled();
    fireEvent.keyDown(box, { key: "Escape" });

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, once(dec10)));
    expect(onSave).toHaveBeenCalledTimes(1);
  }),
);

test(
  "in the sheet, a day picked from the system picker saves at once",
  inSheet(async () => {
    const onSave = renderReminder(once(dec3));
    openEditor();
    fireEvent.change(await screen.findByLabelText(words.date), { target: { value: "2026-12-10" } });

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, once(dec10)));
    expect(screen.getByRole("dialog", { name: field.label })).toBeDefined();
  }),
);

test(
  "in the sheet, Add Reminder opens the system date picker at once",
  inSheet(async () => {
    const showPicker = vi.fn();
    const own = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "showPicker");
    Object.defineProperty(HTMLInputElement.prototype, "showPicker", { configurable: true, value: showPicker });
    try {
      renderReminder(null);
      openEditor();
      expect(showPicker).toHaveBeenCalledTimes(1);
      expect(showPicker.mock.contexts[0]).toBe(date());
    } finally {
      if (own) Object.defineProperty(HTMLInputElement.prototype, "showPicker", own);
      else delete (HTMLInputElement.prototype as { showPicker?: unknown }).showPicker;
    }
  }),
);

test("a monthly Reminder kept on the 31st keeps that day when the same day is typed again through other days", async () => {
  const nov30 = localAt(2026, 10, 30, 0, 0);
  const onSave = renderReminder({ ...once(nov30), repeat: "monthly", anchor: 31 });
  openEditor();
  const box = await screen.findByLabelText(words.date);
  fireEvent.change(box, { target: { value: "2026-11-01" } });
  fireEvent.change(box, { target: { value: "2026-11-30" } });
  fireEvent.keyDown(box, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(onSave).not.toHaveBeenCalled();
});
