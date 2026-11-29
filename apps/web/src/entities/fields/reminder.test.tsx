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
const remove = () => screen.getByRole("button", { name: words.removeReminder });

test("an empty one is Add Reminder; its editor has every control, the ones that need a date disabled", async () => {
  renderReminder(null);
  expect(box().textContent).toContain(copy.records.page.addFact(field.label));

  openEditor();
  expect(await screen.findByRole("dialog", { name: field.label })).toBeDefined();
  expect(date().value).toBe("");
  expect(time().disabled).toBe(true);
  expect(repeat(copy.optionLists.fixed.repeats.never).hasAttribute("disabled")).toBe(true);
  expect(dayToggle(1).hasAttribute("disabled")).toBe(true);
  expect((remove() as HTMLButtonElement).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: words.markDone.label("Pay rent") })).toBeNull();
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

test("Weekly saves at once, a day toggle saves the days, and the days wait for Weekly; Daily shows every day on", async () => {
  const onSave = renderReminder(once(dec3));
  openEditor();
  await screen.findByRole("dialog", { name: field.label });
  expect(dayToggle(1).hasAttribute("disabled")).toBe(true);

  fireEvent.click(repeat(copy.optionLists.fixed.repeats.weekly));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3), repeat: "weekly" }));
  expect(dayToggle(1).hasAttribute("disabled")).toBe(false);
  expect(dayToggle(new Date(dec3).getDay()).getAttribute("aria-pressed")).toBe("true");

  fireEvent.click(dayToggle(5));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3), repeat: "weekly", days: [new Date(dec3).getDay(), 5].toSorted() }));

  fireEvent.click(repeat(copy.optionLists.fixed.repeats.daily));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3), repeat: "daily" }));
  for (let day = 0; day < 7; day++) expect(dayToggle(day).getAttribute("aria-pressed")).toBe("true");
  expect(dayToggle(1).hasAttribute("disabled")).toBe(true);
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
  const done = screen.getByRole("button", { name: words.markDone.label("Pay rent") });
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

test("a lost time, repeat or whole Reminder is a loss, so it offers Undo", () => {
  const loses = (before: unknown, after: unknown) => webKindPart(field).loses?.(before, after);
  expect(loses(once(dec3At0930, true), once(dec3))).toBe(true);
  expect(loses({ ...once(dec3), repeat: "weekly" }, once(dec3))).toBe(true);
  expect(loses(once(dec3), null)).toBe(true);
  expect(loses(once(dec3), { ...once(dec3), repeat: "daily" })).toBe(false);
  expect(loses(null, once(dec3))).toBe(false);
});
