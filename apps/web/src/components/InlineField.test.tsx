import { copy } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { InlineField, type InlineSaveOn } from "./InlineField";
import { WithQueries } from "../test-queries";

function Harness({
  initial = "Acme",
  saveOn,
  multiline = false,
  onSave = vi.fn(),
  reject,
  check,
}: {
  initial?: string;
  saveOn?: InlineSaveOn;
  multiline?: boolean;
  onSave?: (value: string) => void;
  reject?: (value: string) => string | null;
  check?: (value: string) => string | null;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <InlineField
        value={value}
        saveOn={saveOn}
        check={check}
        onSave={async (next) => {
          const failure = reject?.(next) ?? null;
          if (failure) return failure;
          onSave(next);
          setValue(next);
          return null;
        }}
      >
        {(field) => {
          const props = {
            id: field.id,
            "aria-label": "Name",
            value: field.value,
            "aria-invalid": field.invalid || undefined,
            "aria-describedby": field.describedBy,
          };
          return multiline ? <textarea {...props} onChange={(event) => field.onChange(event.target.value)} /> : <input {...props} onChange={(event) => field.onChange(event.target.value)} />;
        }}
      </InlineField>
      <button type="button">Elsewhere</button>
    </>
  );
}

const nameBox = () => screen.getByRole("textbox", { name: "Name" }) as HTMLTextAreaElement;

function type(text: string) {
  nameBox().focus();
  fireEvent.change(nameBox(), { target: { value: text } });
}

test("Enter saves the typed value and leaves the field", async () => {
  const onSave = vi.fn();
  render(<Harness onSave={onSave} />, { wrapper: WithQueries });

  type("Globex");
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.keyDown(nameBox(), { key: "Enter" });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Globex"));
  expect(onSave).toHaveBeenCalledTimes(1);
  expect(nameBox().value).toBe("Globex");
  expect(document.activeElement).not.toBe(nameBox());
});

test("leaving the field saves it", async () => {
  const onSave = vi.fn();
  render(<Harness onSave={onSave} />, { wrapper: WithQueries });

  type("Globex");
  fireEvent.blur(nameBox(), { relatedTarget: screen.getByRole("button", { name: "Elsewhere" }) });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Globex"));
});

test("Escape puts the saved value back and saves nothing", async () => {
  const onSave = vi.fn();
  render(<Harness onSave={onSave} />, { wrapper: WithQueries });

  type("Globex");
  fireEvent.keyDown(nameBox(), { key: "Escape" });
  expect(nameBox().value).toBe("Acme");
  fireEvent.blur(nameBox());

  await Promise.resolve();
  expect(onSave).not.toHaveBeenCalled();
});

test("a value typed back to the saved one saves nothing", async () => {
  const onSave = vi.fn();
  render(<Harness onSave={onSave} />, { wrapper: WithQueries });

  type("Globex");
  type("Acme");
  fireEvent.keyDown(nameBox(), { key: "Enter" });

  await Promise.resolve();
  expect(onSave).not.toHaveBeenCalled();
});

test("an invalid value shows why at the field, keeps the draft and saves nothing", async () => {
  const onSave = vi.fn();
  render(<Harness onSave={onSave} reject={(value) => (value === "" ? copy.fields.errors.nameRequired : null)} />, { wrapper: WithQueries });

  type("");
  fireEvent.keyDown(nameBox(), { key: "Enter" });

  const error = await screen.findByRole("alert");
  expect(error.textContent).toBe(copy.fields.errors.nameRequired);
  expect(nameBox().getAttribute("aria-invalid")).toBe("true");
  expect(nameBox().getAttribute("aria-describedby")).toBe(error.id);
  expect(nameBox().value).toBe("");
  expect(onSave).not.toHaveBeenCalled();

  fireEvent.change(nameBox(), { target: { value: "Globex" } });
  expect(screen.queryByRole("alert")).toBeNull();
});

test("with a check, the error follows the edits: it stays while the value is still wrong and goes once fixed", async () => {
  const rule = (value: string) => (value.includes("@") ? null : "Must have an @.");
  render(<Harness reject={rule} check={rule} />, { wrapper: WithQueries });

  type("ada");
  fireEvent.keyDown(nameBox(), { key: "Enter" });
  expect((await screen.findByRole("alert")).textContent).toBe("Must have an @.");

  fireEvent.change(nameBox(), { target: { value: "ada." } });
  expect(screen.getByRole("alert").textContent).toBe("Must have an @.");
  expect(nameBox().getAttribute("aria-invalid")).toBe("true");

  fireEvent.change(nameBox(), { target: { value: "ada@x" } });
  expect(screen.queryByRole("alert")).toBeNull();
  expect(nameBox().getAttribute("aria-invalid")).toBeNull();
});

test("leaving an invalid value keeps it as typed, with its reason", async () => {
  render(<Harness reject={() => "Not that one."} />, { wrapper: WithQueries });

  type("Globex");
  fireEvent.click(screen.getByRole("button", { name: "Elsewhere" }));
  nameBox().blur();

  expect(await screen.findByRole("alert")).toBeDefined();
  expect(nameBox().value).toBe("Globex");
});

test("Escape after an invalid value clears the error with the draft", async () => {
  render(<Harness reject={() => "Not that one."} />, { wrapper: WithQueries });

  type("Globex");
  fireEvent.keyDown(nameBox(), { key: "Enter" });
  await screen.findByRole("alert");
  fireEvent.keyDown(nameBox(), { key: "Escape" });

  expect(screen.queryByRole("alert")).toBeNull();
  expect(nameBox().value).toBe("Acme");
});

test("in multi-line text Enter is a new line and Ctrl+Enter saves", async () => {
  const onSave = vi.fn();
  render(<Harness multiline onSave={onSave} />, { wrapper: WithQueries });

  type("Line one");
  fireEvent.keyDown(nameBox(), { key: "Enter" });
  await Promise.resolve();
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.keyDown(nameBox(), { key: "Enter", ctrlKey: true });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Line one"));
});

test("a field that saves on change saves every change at once", async () => {
  const onSave = vi.fn();
  render(<Harness saveOn="change" onSave={onSave} />, { wrapper: WithQueries });

  type("Globex");

  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Globex"));
});

test("while it holds a draft the field is marked as editing, so a dialog leaves Escape to it", () => {
  render(<Harness />, { wrapper: WithQueries });
  const field = nameBox().closest("[data-slot='inline-field']") as HTMLElement;

  expect(field.hasAttribute("data-editing")).toBe(false);
  type("Globex");
  expect(field.hasAttribute("data-editing")).toBe(true);
});

test("Enter on a value the check refuses keeps the field, with why, and saves nothing", async () => {
  const onSave = vi.fn();
  const rule = (value: string) => (value.includes("@") ? null : "Must have an @.");
  render(<Harness onSave={onSave} reject={rule} check={rule} />, { wrapper: WithQueries });

  type("ada");
  fireEvent.keyDown(nameBox(), { key: "Enter" });

  expect((await screen.findByRole("alert")).textContent).toBe("Must have an @.");
  expect(document.activeElement).toBe(nameBox());
  expect(onSave).not.toHaveBeenCalled();
});

test("leaving a value the check refuses shows why and sends nothing, as Enter does", async () => {
  const rule = (value: string) => (value.includes("@") ? null : "Must have an @.");
  const sent = vi.fn(rule);
  render(<Harness reject={sent} check={rule} />, { wrapper: WithQueries });

  type("ada");
  fireEvent.blur(nameBox());

  expect((await screen.findByRole("alert")).textContent).toBe("Must have an @.");
  expect(sent).not.toHaveBeenCalled();
  expect(nameBox().value).toBe("ada");
});

function Saved({ value, onSave }: { value: string; onSave: (value: string) => string | null }) {
  return (
    <>
      <InlineField value={value} onSave={onSave}>
        {(field) => <input aria-label="Name" aria-describedby={field.describedBy} value={field.value} onChange={(event) => field.onChange(event.target.value)} />}
      </InlineField>
      <button type="button">Elsewhere</button>
    </>
  );
}

test("a draft whose saved value changes under it is not saved over that change by blur; Enter saves it", async () => {
  const onSave = vi.fn((_value: string): string | null => "Not saved.");
  const { rerender } = render(<Saved value="Acme" onSave={onSave} />, { wrapper: WithQueries });
  type("Acme Labs");
  fireEvent.keyDown(nameBox(), { key: "Enter" });
  const failed = (await screen.findByRole("alert")).textContent;
  onSave.mockClear();
  onSave.mockReturnValue(null);

  rerender(<Saved value="Acme Inc" onSave={onSave} />);
  expect(screen.getByRole("alert").textContent).not.toBe(failed);
  nameBox().focus();
  fireEvent.blur(nameBox(), { relatedTarget: screen.getByRole("button", { name: "Elsewhere" }) });
  await Promise.resolve();
  expect(onSave).not.toHaveBeenCalled();
  expect(nameBox().value).toBe("Acme Labs");

  nameBox().focus();
  fireEvent.keyDown(nameBox(), { key: "Enter" });
  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Acme Labs"));
});

test("a refetch that brings back the value a draft was typed over takes the change away again: blur saves it", async () => {
  const onSave = vi.fn((_value: string): string | null => "Not saved.");
  const { rerender } = render(<Saved value="Acme" onSave={onSave} />, { wrapper: WithQueries });
  type("Acme Labs");
  fireEvent.keyDown(nameBox(), { key: "Enter" });
  await screen.findByRole("alert");
  rerender(<Saved value="Acme Inc" onSave={onSave} />);
  onSave.mockClear();
  onSave.mockReturnValue(null);

  rerender(<Saved value="Acme" onSave={onSave} />);
  nameBox().focus();
  fireEvent.blur(nameBox());

  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Acme Labs"));
});

test("Enter on a button or link inside the field is left to it, so it acts and keeps focus; Enter in a time box saves and keeps focus", async () => {
  const onSave = vi.fn();
  render(
    <InlineField value="09:00" onSave={onSave}>
      {(field) => (
        <>
          <input aria-label="Time" type="time" value={field.value} onChange={(event) => field.onChange(event.target.value)} />
          <button type="button">Clear Time</button>
          <a href="https://example.com">Open Website</a>
        </>
      )}
    </InlineField>,
    { wrapper: WithQueries },
  );
  for (const name of ["Clear Time", "Open Website"]) {
    const inner = name === "Clear Time" ? screen.getByRole("button", { name }) : screen.getByRole("link", { name });
    inner.focus();
    expect(fireEvent.keyDown(inner, { key: "Enter" })).toBe(true);
    expect(document.activeElement).toBe(inner);
  }

  const time = screen.getByLabelText("Time");
  time.focus();
  fireEvent.change(time, { target: { value: "10:30" } });
  expect(fireEvent.keyDown(time, { key: "Enter" })).toBe(false);
  await waitFor(() => expect(onSave).toHaveBeenCalledWith("10:30"));
  expect(document.activeElement).toBe(time);
});
