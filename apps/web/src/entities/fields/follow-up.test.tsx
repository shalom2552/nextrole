import { contactType, copy, followUpField } from "@nextrole/shared";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { EntityInlineField } from "../EntityInlineField";
import { WithQueries } from "../../test-queries";
import { FollowUpCell } from "./cells";
import { formatInstant, formatInstantDay, formatTime } from "./day";

const label = followUpField.label;
const timeLabel = copy.fields.dayTime.timeLabel(label);
const noteLabel = copy.fields.followUp.noteLabel(label);
const localAt = (...parts: [number, number, number, number?, number?]) => new Date(...(parts as [number, number, number, number, number])).toISOString();
const nov26 = localAt(2026, 10, 26, 0, 0);
const nov26At1530 = localAt(2026, 10, 26, 15, 30);

function Saved({ initial, onSave }: { initial: unknown; onSave: (field: unknown, value: unknown) => Promise<null> }) {
  const [value, setValue] = useState(initial);
  return (
    <EntityInlineField
      type={contactType}
      id="follow-up"
      field={followUpField}
      value={value}
      onSave={async (field, next) => {
        setValue(next);
        return onSave(field, next);
      }}
    />
  );
}

function renderFollowUp(value: unknown) {
  const onSave = vi.fn(async (_field: unknown, _value: unknown) => null);
  render(
    <TooltipProvider>
      <label htmlFor="follow-up">{label}</label>
      <Saved initial={value} onSave={onSave} />
      <button type="button">Elsewhere</button>
    </TooltipProvider>,
    { wrapper: WithQueries },
  );
  return onSave;
}

const day = () => screen.getByLabelText(label) as HTMLInputElement;
const leave = () => act(() => screen.getByRole("button", { name: "Elsewhere" }).focus());

test("a day picked west of UTC is saved as that zone's local midnight, not UTC midnight", async () => {
  vi.stubEnv("TZ", "America/Los_Angeles");
  try {
    const onSave = renderFollowUp(null);

    act(() => day().focus());
    fireEvent.change(day(), { target: { value: "2026-11-26" } });
    leave();

    await waitFor(() => expect(onSave).toHaveBeenCalledWith(followUpField, { at: "2026-11-26T08:00:00.000Z", timed: false, note: null }));
  } finally {
    vi.unstubAllEnvs();
  }
});

test("an empty Follow-Up is a quiet day box and a time box that waits for a day, with no note or Clear", () => {
  renderFollowUp(null);

  expect(day().value).toBe("");
  expect((screen.getByLabelText(timeLabel) as HTMLInputElement).disabled).toBe(true);
  expect(screen.queryByLabelText(noteLabel)).toBeNull();
  expect(screen.queryByRole("button", { name: copy.records.fields.clear(label) })).toBeNull();
});

test("picking a day saves the start of that local day, with no time and no note, once focus leaves", async () => {
  const onSave = renderFollowUp(null);

  act(() => day().focus());
  fireEvent.change(day(), { target: { value: "2026-11-26" } });
  expect((screen.getByLabelText(timeLabel) as HTMLInputElement).disabled).toBe(false);
  expect(onSave).not.toHaveBeenCalled();
  leave();

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(followUpField, { at: nov26, timed: false, note: null }));
});

test("adding a time keeps the day and saves the moment, and Clear on the time takes it back to the day", async () => {
  const onSave = renderFollowUp({ at: nov26, timed: false, note: "Ask" });
  const time = screen.getByLabelText(timeLabel) as HTMLInputElement;

  act(() => time.focus());
  fireEvent.change(time, { target: { value: "15:30" } });
  leave();
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(followUpField, { at: nov26At1530, timed: true, note: "Ask" }));

  const clearTime = screen.getByRole("button", { name: copy.records.fields.clear(timeLabel) });
  act(() => clearTime.focus());
  fireEvent.click(clearTime);
  await waitFor(() => expect(onSave).toHaveBeenLastCalledWith(followUpField, { at: nov26, timed: false, note: "Ask" }));
  expect(document.activeElement).toBe(clearTime);
  expect(clearTime.getAttribute("aria-disabled")).toBe("true");
  leave();
  expect(screen.queryByRole("button", { name: copy.records.fields.clear(timeLabel) })).toBeNull();
});

test("a note saves on Enter with the day it belongs to", async () => {
  const onSave = renderFollowUp({ at: nov26At1530, timed: true, note: null });
  const note = screen.getByRole("textbox", { name: noteLabel });

  act(() => note.focus());
  fireEvent.change(note, { target: { value: "Ask about the take-home" } });
  fireEvent.keyDown(note, { key: "Enter" });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(followUpField, { at: nov26At1530, timed: true, note: "Ask about the take-home" }));
});

test("a year still being typed stays as typed, never read as a 1900s year", () => {
  renderFollowUp(null);

  act(() => day().focus());
  fireEvent.change(day(), { target: { value: "0020-11-26" } });

  expect(day().value).toBe("0020-11-26");
});

test("moving a timed Follow-Up to another day keeps its time", async () => {
  const onSave = renderFollowUp({ at: nov26At1530, timed: true, note: null });

  act(() => day().focus());
  fireEvent.change(day(), { target: { value: "2026-11-28" } });
  leave();

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(followUpField, { at: localAt(2026, 10, 28, 15, 30), timed: true, note: null }));
});

test("a timed Follow-Up's day emptied while typing keeps its time and note and saves nothing, then a new day saves with them", async () => {
  const onSave = renderFollowUp({ at: nov26At1530, timed: true, note: "Ask" });

  act(() => day().focus());
  fireEvent.change(day(), { target: { value: "" } });

  expect(screen.getByLabelText(timeLabel)).toBeDefined();
  expect((screen.getByRole("textbox", { name: noteLabel }) as HTMLInputElement).value).toBe("Ask");
  leave();
  await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  expect(onSave).not.toHaveBeenCalled();
  expect(day().value).toBe("2026-11-26");

  act(() => day().focus());
  fireEvent.change(day(), { target: { value: "" } });
  fireEvent.change(day(), { target: { value: "2026-11-25" } });
  leave();
  await waitFor(() => expect(onSave).toHaveBeenCalledWith(followUpField, { at: localAt(2026, 10, 25, 15, 30), timed: true, note: "Ask" }));
});

test("a year typed digit by digit keeps the Follow-Up's time", async () => {
  const onSave = renderFollowUp({ at: nov26At1530, timed: true, note: "Ask" });

  act(() => day().focus());
  for (const typed of ["0002-11-26", "0020-11-26", "0202-11-26", "2026-11-27"]) fireEvent.change(day(), { target: { value: typed } });
  leave();

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(followUpField, { at: localAt(2026, 10, 27, 15, 30), timed: true, note: "Ask" }));
});

test("Clear empties the whole Follow-Up at once, its time and note too", async () => {
  const onSave = renderFollowUp({ at: nov26At1530, timed: true, note: "Ask" });

  fireEvent.click(screen.getByRole("button", { name: copy.records.fields.clear(label) }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(followUpField, null));
  expect((screen.getByLabelText(timeLabel) as HTMLInputElement).disabled).toBe(true);
  expect(document.activeElement).toBe(day());
});

test("a day and its time read in words at rest", () => {
  renderFollowUp({ at: nov26At1530, timed: true, note: null });

  const words = [...document.querySelectorAll("[data-slot=date-words]")].map((span) => span.textContent);
  expect(words).toEqual([formatInstantDay(nov26At1530), formatTime(nov26At1530)]);
});

test("a list shows the day, the time when it has one, and the note after it", () => {
  const { rerender, container } = render(<FollowUpCell field={followUpField} value={{ at: nov26, timed: false, note: null }} />);
  expect(container.textContent).toBe(formatInstantDay(nov26));

  rerender(<FollowUpCell field={followUpField} value={{ at: nov26At1530, timed: true, note: "Ask" }} />);
  expect(container.textContent).toContain(formatInstant(nov26At1530));
  expect(container.textContent).toContain("Ask");

  rerender(<FollowUpCell field={followUpField} value={null} />);
  expect(container.textContent).toBe("");
});
