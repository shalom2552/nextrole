import { copy, type FieldOfKind, formatTime, formatWeekdayOf, noteType, taskType } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { whenTones } from "../../components/when-tone";
import { EntityInlineField } from "../EntityInlineField";
import { WithQueries } from "../../test-queries";
import { ReminderCell } from "./cells";
import { webKindPart } from "./kinds";

const field = noteType.fields.find((candidate) => candidate.kind === "reminder") as FieldOfKind<"reminder">;
const words = copy.records.notes;
const timeLabel = copy.fields.dayTime.timeLabel(field.label);
const localAt = (...parts: [number, number, number, number, number]) => new Date(...parts).toISOString();
const dec3 = localAt(2026, 11, 3, 0, 0);
const dec3At0930 = localAt(2026, 11, 3, 9, 30);
const dec10 = localAt(2026, 11, 10, 0, 0);
const once = (at: string, timed = false) => ({ at, timed, repeat: "never", days: [], anchor: null });

function Saved({ initial, onSave }: { initial: unknown; onSave: (field: unknown, value: unknown) => Promise<null> }) {
  const [value, setValue] = useState(initial);
  return (
    <EntityInlineField
      type={noteType}
      id="reminder"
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

function renderReminder(value: unknown) {
  const onSave = vi.fn(async (_field: unknown, _value: unknown) => null);
  render(
    <TooltipProvider>
      <Saved initial={value} onSave={onSave} />
      <button type="button">Elsewhere</button>
    </TooltipProvider>,
    { wrapper: WithQueries },
  );
  return onSave;
}

const toggle = () => screen.getByRole("switch", { name: field.label });
const date = () => screen.getByLabelText(words.date) as HTMLInputElement;
const time = () => screen.getByLabelText(timeLabel) as HTMLInputElement;
const repeat = (name: string) => screen.getByRole("radio", { name });
const dayToggle = (day: number) => screen.getByRole("button", { name: formatWeekdayOf(day, "long") });
const repeatRow = () => screen.getByRole("button", { name: new RegExp(`^${words.repeat}`) });
const ending = (name: string) => within(screen.getByRole("radiogroup", { name: words.ends })).getByRole("radio", { name });
const openRepeat = () => fireEvent.click(repeatRow());
const noDays = () => expect(screen.queryByRole("toolbar", { name: words.days, hidden: true })).toBeNull();
const leave = () => act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());
const todayAt = () => {
  const now = new Date();
  return localAt(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0);
};

test("an empty one is a card with its name and a switch that is off, and nothing else", () => {
  renderReminder(null);
  const card = screen.getByRole("region", { name: field.label });
  expect(within(card).getByRole("heading", { name: field.label })).toBeDefined();
  expect(toggle().getAttribute("aria-checked")).toBe("false");
  expect(screen.queryByLabelText(words.date)).toBeNull();
  expect(screen.queryByRole("radiogroup", { name: words.repeat })).toBeNull();
  expect(screen.queryByRole("button", { name: words.markDone.tooltip })).toBeNull();
});

test("the switch on writes a Reminder for today with no time and no repeat, and shows its date, time and Repeat in the card", async () => {
  const onSave = renderReminder(null);
  fireEvent.click(toggle());

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, once(todayAt())));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(toggle().getAttribute("aria-checked")).toBe("true");
  expect(date()).toBeDefined();
  expect(time()).toBeDefined();
  expect(repeatRow().textContent).toContain(words.rule.none);
  openRepeat();
  expect(repeat(copy.optionLists.fixed.repeats.never).getAttribute("aria-checked")).toBe("true");
  noDays();
});

test("Repeat rests folded as one row with the rule in words, and opens its options in place under it", () => {
  renderReminder({ ...once(dec3), repeat: "weekly", days: [1, 3], every: 2 });
  expect(repeatRow().getAttribute("aria-expanded")).toBe("false");
  expect(repeatRow().textContent).toContain("Every 2 weeks on Mon and Wed");
  expect(screen.queryByRole("radiogroup", { name: words.repeat })).toBeNull();

  openRepeat();
  expect(repeatRow().getAttribute("aria-expanded")).toBe("true");
  const options = document.getElementById(repeatRow().getAttribute("aria-controls") ?? "");
  expect(options?.contains(screen.getByRole("radiogroup", { name: words.repeat }))).toBe(true);
  expect(screen.getAllByRole("button", { name: /day$/ }).map((day) => day.getAttribute("aria-label"))).toEqual([1, 2, 3, 4, 5, 6, 0].map((day) => formatWeekdayOf(day, "long")));

  openRepeat();
  expect(repeatRow().getAttribute("aria-expanded")).toBe("false");
  expect(screen.queryByRole("radiogroup", { name: words.repeat })).toBeNull();
});

test("Every N saves when focus leaves its box, with a whole number from 1 to 99, and the words follow", async () => {
  const daily = { ...once(dec3), repeat: "daily" };
  const onSave = renderReminder(daily);
  openRepeat();
  const every = screen.getByLabelText(words.every) as HTMLTextAreaElement;
  expect(every.inputMode).toBe("numeric");
  expect(every.value).toBe("1");

  act(() => every.focus());
  fireEvent.change(every, { target: { value: "100" } });
  leave();
  await act(async () => {});
  expect(onSave).not.toHaveBeenCalled();
  expect(every.value).toBe("1");

  act(() => every.focus());
  fireEvent.change(every, { target: { value: "3" } });
  leave();
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...daily, every: 3 }));
  expect(repeatRow().textContent).toContain(words.rule.every(3, words.rule.units.daily));
});

test("Monthly says the day of the month it lands on", () => {
  renderReminder({ ...once(dec3), repeat: "monthly" });
  openRepeat();
  expect(screen.getByText(words.rule.landsOn("3rd"))).toBeDefined();
});

test("Ends After N times saves the day of the Nth time as the end day", async () => {
  const weekly = { ...once(dec3), repeat: "weekly", every: 2 };
  const onSave = renderReminder(weekly);
  openRepeat();
  fireEvent.click(ending(words.endings.after));
  const times = screen.getByLabelText(words.timesLabel) as HTMLTextAreaElement;
  expect(times.inputMode).toBe("numeric");
  fireEvent.change(times, { target: { value: "3" } });
  fireEvent.keyDown(times, { key: "Enter" });
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...weekly, until: "2026-12-31" }));
  expect(ending(words.endings.after).getAttribute("aria-checked")).toBe("true");

  fireEvent.click(ending(words.endings.never));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, weekly));
});

test("the switch off writes none and leaves only the card's header", async () => {
  const onSave = renderReminder({ ...once(dec3At0930, true), repeat: "daily" });
  fireEvent.click(toggle());

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, null));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(screen.queryByLabelText(words.date)).toBeNull();
});

test("a day typed saves once, when focus leaves the card", async () => {
  const onSave = renderReminder(once(dec3));
  act(() => date().focus());
  fireEvent.change(date(), { target: { value: "2026-12-10" } });
  expect(onSave).not.toHaveBeenCalled();
  leave();

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, once(dec10)));
  expect(onSave).toHaveBeenCalledTimes(1);
});

test("Weekly saves at once and brings the days, a day toggle saves them, and another Repeat takes the days away", async () => {
  const onSave = renderReminder(once(dec3));
  openRepeat();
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
  fireEvent.change(time(), { target: { value: "09:30" } });
  fireEvent.keyDown(time(), { key: "Enter" });
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3At0930, true), repeat: "weekly", days: [1, 3] }));

  fireEvent.click(screen.getByRole("button", { name: copy.records.fields.clear(timeLabel) }));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...once(dec3), repeat: "weekly", days: [1, 3] }));
});

test("a list shows the day, and the time when it has one", () => {
  const { rerender, container } = render(<ReminderCell field={field} value={once(dec3)} today="2026-11-23" />);
  expect(container.textContent).toBe("Dec 3");
  rerender(<ReminderCell field={field} value={once(dec3At0930, true)} today="2026-11-23" />);
  expect(container.textContent).toBe(`Dec 3, ${formatTime(dec3At0930)}`);
  rerender(<ReminderCell field={field} value={null} />);
  expect(container.textContent).toBe("");
});

const taskDay = taskType.fields.find((candidate) => candidate.key === "day") as FieldOfKind<"reminder">;

test("a past day takes the overdue tone in a list; a done Task keeps its day faint, a done Note says Done, each by its own type's rule", () => {
  const cell = (value: unknown, state: string, today = "2026-12-11") => <ReminderCell field={taskDay} value={value} values={{ state, day: value }} today={today} />;
  const { rerender, container } = render(cell(once(dec3), "open"));
  const shown = () => container.firstElementChild as HTMLElement;
  expect(container.textContent).toBe("Dec 3");
  expect(shown().className).toContain(whenTones.overdue);
  rerender(cell(once(dec3), "open", "2026-12-03"));
  expect(shown().className).not.toContain(whenTones.overdue);
  rerender(cell(once(dec3), "done"));
  expect(container.textContent).toBe("Dec 3");
  expect(shown().className).toContain(whenTones.done);
  expect(shown().className).not.toContain(whenTones.overdue);
  rerender(cell(null, "done"));
  expect(container.textContent).toBe("");
  rerender(<ReminderCell field={field} value={once(dec3)} values={{ state: "done", reminder: { ...once(dec3), repeat: "daily" } }} today="2026-12-11" />);
  expect(container.textContent).toBe("Dec 3");
  rerender(<ReminderCell field={field} value={once(dec3)} values={{ state: "done", reminder: once(dec3) }} today="2026-12-11" />);
  expect(container.textContent).toBe(words.doneMark);
});

test("a done Task's Due card heads no state, since its date box already says the day", () => {
  render(
    <TooltipProvider>
      <EntityInlineField type={taskType} id="day" field={taskDay} value={once(dec3)} values={{ title: "Send the portfolio", state: "done", day: once(dec3) }} onSave={async () => null} />
    </TooltipProvider>,
    { wrapper: WithQueries },
  );
  expect(screen.getByRole("region", { name: taskDay.label }).querySelector("[data-slot=reminder-state]")).toBeNull();
});

test("a Task due today heads no state on its Due card; only Overdue is said there", () => {
  const now = new Date();
  const today = localAt(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0);
  const card = (day: string) => (
    <TooltipProvider>
      <EntityInlineField type={taskType} id="day" field={taskDay} value={once(day)} values={{ title: "Send the portfolio", state: "open", day: once(day) }} onSave={async () => null} />
    </TooltipProvider>
  );
  const { rerender } = render(card(today), { wrapper: WithQueries });
  const state = () => screen.getByRole("region", { name: taskDay.label }).querySelector("[data-slot=reminder-state]");
  expect(state()).toBeNull();
  rerender(card(localAt(2020, 0, 2, 0, 0)));
  expect(state()?.className).toContain(whenTones.overdue);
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

function onPhone(run: () => Promise<void>) {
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

test(
  "on a phone, a year typed digit by digit is one write when focus leaves the card",
  onPhone(async () => {
    const onSave = renderReminder(once(dec3));
    const box = date();
    act(() => box.focus());
    for (const value of ["0002-12-10", "0020-12-10", "0202-12-10", "2026-12-10"]) {
      fireEvent.keyDown(box, { key: value.at(3) });
      fireEvent.change(box, { target: { value } });
    }
    expect(onSave).not.toHaveBeenCalled();
    leave();

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, once(dec10)));
    expect(onSave).toHaveBeenCalledTimes(1);
  }),
);

test(
  "on a phone, a day picked from the system picker saves at once",
  onPhone(async () => {
    const onSave = renderReminder(once(dec3));
    fireEvent.change(date(), { target: { value: "2026-12-10" } });

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, once(dec10)));
  }),
);

test("a monthly Reminder kept on the 31st keeps that day when the same day is typed again through other days", async () => {
  const nov30 = localAt(2026, 10, 30, 0, 0);
  const onSave = renderReminder({ ...once(nov30), repeat: "monthly", anchor: 31 });
  act(() => date().focus());
  fireEvent.change(date(), { target: { value: "2026-11-01" } });
  fireEvent.change(date(), { target: { value: "2026-11-30" } });
  leave();

  await act(async () => {});
  expect(onSave).not.toHaveBeenCalled();
});

const ends = () => screen.getByLabelText(words.endDay) as HTMLInputElement;

test("a repeat can end on a day no earlier than its date, saved when focus leaves the card, and Clear takes the end away", async () => {
  const weekly = { ...once(dec3), repeat: "weekly", days: [4] };
  const onSave = renderReminder(weekly);
  openRepeat();
  expect(ending(words.endings.never).getAttribute("aria-checked")).toBe("true");
  fireEvent.click(ending(words.endings.on));
  expect(ends().value).toBe("");
  expect(ends().min).toBe("2026-12-03");

  act(() => ends().focus());
  fireEvent.change(ends(), { target: { value: "2026-12-31" } });
  leave();
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { ...weekly, until: "2026-12-31" }));

  fireEvent.click(screen.getByRole("button", { name: copy.records.fields.clear(words.endDay) }));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, weekly));
  expect(onSave).toHaveBeenCalledTimes(2);
});

test("a Reminder that never repeats has no end to set", () => {
  renderReminder(once(dec3));
  openRepeat();
  expect(screen.queryByRole("radiogroup", { name: words.ends })).toBeNull();
});
