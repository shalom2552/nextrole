import { copy, type FieldDefinition, noteType } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { EntityInlineField } from "../EntityInlineField";
import { WithQueries } from "../../test-queries";
import { DayTimeCell } from "./cells";
import { formatInstant, formatInstantDay, formatTime } from "./day";
import { webKindPart } from "./kinds";

const field = noteType.fields.find((candidate) => candidate.kind === "dayTime") as FieldDefinition & { kind: "dayTime" };
const label = field.label;
const timeLabel = copy.fields.dayTime.timeLabel(label);
const localAt = (...parts: [number, number, number, number?, number?]) => new Date(...(parts as [number, number, number, number, number])).toISOString();
const nov26 = localAt(2026, 10, 26, 0, 0);
const nov26At1530 = localAt(2026, 10, 26, 15, 30);

function Saved({ initial, onSave }: { initial: unknown; onSave: (field: unknown, value: unknown) => Promise<null> }) {
  const [value, setValue] = useState(initial);
  return (
    <EntityInlineField
      type={noteType}
      id="reminder"
      field={field}
      value={value}
      onSave={async (saved, next) => {
        setValue(next);
        return onSave(saved, next);
      }}
    />
  );
}

function renderDayTime(value: unknown) {
  const onSave = vi.fn(async (_field: unknown, _value: unknown) => null);
  render(
    <TooltipProvider>
      <label htmlFor="reminder">{label}</label>
      <Saved initial={value} onSave={onSave} />
      <button type="button">Elsewhere</button>
    </TooltipProvider>,
    { wrapper: WithQueries },
  );
  return onSave;
}

const day = () => screen.getByLabelText(label) as HTMLInputElement;
const leave = () => act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());

test("an empty one is one day box, with no time, note or Clear", () => {
  renderDayTime(null);

  expect(day().value).toBe("");
  expect(screen.queryByLabelText(timeLabel)).toBeNull();
  expect(screen.queryAllByRole("textbox")).toEqual([]);
  expect(screen.queryByRole("button", { name: copy.records.fields.clear(label) })).toBeNull();
});

test("picking a day saves the start of that local day with no time, and has no note box", async () => {
  const onSave = renderDayTime(null);

  act(() => day().focus());
  fireEvent.change(day(), { target: { value: "2026-11-26" } });
  leave();

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, { at: nov26, timed: false }));
  expect(screen.queryAllByRole("textbox")).toEqual([]);
});

test("adding a time saves the moment, and Clear on the time takes it back to the day", async () => {
  const onSave = renderDayTime({ at: nov26, timed: false });
  const time = screen.getByLabelText(timeLabel) as HTMLInputElement;

  act(() => time.focus());
  fireEvent.change(time, { target: { value: "15:30" } });
  leave();
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { at: nov26At1530, timed: true }));

  fireEvent.click(screen.getByRole("button", { name: copy.records.fields.clear(timeLabel) }));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, { at: nov26, timed: false }));
});

test("moving a timed one to another day keeps its time, and Clear empties it", async () => {
  const onSave = renderDayTime({ at: nov26At1530, timed: true });

  act(() => day().focus());
  fireEvent.change(day(), { target: { value: "2026-11-28" } });
  leave();
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(field, { at: localAt(2026, 10, 28, 15, 30), timed: true }));

  fireEvent.click(screen.getByRole("button", { name: copy.records.fields.clear(label) }));
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(field, null));
  expect(screen.queryByLabelText(timeLabel)).toBeNull();
});

test("a day and its time read in words at rest", () => {
  renderDayTime({ at: nov26At1530, timed: true });

  const words = [...document.querySelectorAll("[data-slot=date-words]")].map((span) => span.textContent);
  expect(words).toEqual([formatInstantDay(nov26At1530), formatTime(nov26At1530)]);
});

test("a list shows the day, and the time when it has one", () => {
  const { rerender, container } = render(<DayTimeCell field={field} value={{ at: nov26, timed: false }} />);
  expect(container.textContent).toBe(formatInstantDay(nov26));

  rerender(<DayTimeCell field={field} value={{ at: nov26At1530, timed: true }} />);
  expect(container.textContent).toBe(formatInstant(nov26At1530));

  rerender(<DayTimeCell field={field} value={null} />);
  expect(container.textContent).toBe("");
});

test("only a lost time is a loss", () => {
  const losesTime = (before: unknown, after: unknown) => webKindPart(field).loses?.(before, after);
  expect(losesTime({ at: nov26At1530, timed: true }, { at: nov26, timed: false })).toBe(true);
  expect(losesTime({ at: nov26At1530, timed: true }, null)).toBe(true);
  expect(losesTime({ at: nov26, timed: false }, null)).toBe(false);
});

test("the day and time boxes are one group, and the time box keeps room for Clear only while it has a time", () => {
  renderDayTime({ at: nov26, timed: false });
  const time = screen.getByLabelText(timeLabel);
  const group = day().closest("[data-slot=day-time]");

  expect(group?.contains(time)).toBe(true);
  expect(time.closest("[data-slot=date-input]")?.hasAttribute("data-clearable")).toBe(false);
  expect(day().closest("[data-slot=date-input]")?.hasAttribute("data-clearable")).toBe(true);
});

test("a time to clear keeps room for its Clear", () => {
  renderDayTime({ at: nov26At1530, timed: true });

  expect(screen.getByLabelText(timeLabel).closest("[data-slot=date-input]")?.hasAttribute("data-clearable")).toBe(true);
});
