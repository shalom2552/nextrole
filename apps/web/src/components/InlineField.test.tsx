import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { InlineField, type InlineSaveOn } from "./InlineField";

// A saved value with an inline text field (or textarea) on it; `reject` makes a save fail with that message.
function Harness({
  initial = "Acme",
  saveOn,
  multiline = false,
  onSave = vi.fn(),
  reject,
}: {
  initial?: string;
  saveOn?: InlineSaveOn;
  multiline?: boolean;
  onSave?: (value: string) => void;
  reject?: (value: string) => string | null;
}) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <InlineField
        value={value}
        saveOn={saveOn}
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
          return multiline ? (
            <textarea {...props} onChange={(event) => field.onChange(event.target.value)} />
          ) : (
            <input {...props} onChange={(event) => field.onChange(event.target.value)} />
          );
        }}
      </InlineField>
      <button type="button">Elsewhere</button>
    </>
  );
}

const nameBox = () => screen.getByRole("textbox", { name: "Name" }) as HTMLInputElement;

function type(text: string) {
  nameBox().focus();
  fireEvent.change(nameBox(), { target: { value: text } });
}

test("Enter saves the typed value and leaves the field", async () => {
  const onSave = vi.fn();
  render(<Harness onSave={onSave} />);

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
  render(<Harness onSave={onSave} />);

  type("Globex");
  fireEvent.blur(nameBox(), { relatedTarget: screen.getByRole("button", { name: "Elsewhere" }) });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Globex"));
});

test("Escape puts the saved value back and saves nothing", async () => {
  const onSave = vi.fn();
  render(<Harness onSave={onSave} />);

  type("Globex");
  fireEvent.keyDown(nameBox(), { key: "Escape" });
  expect(nameBox().value).toBe("Acme");
  fireEvent.blur(nameBox());

  await Promise.resolve();
  expect(onSave).not.toHaveBeenCalled();
});

test("leaving it unchanged saves nothing", async () => {
  const onSave = vi.fn();
  render(<Harness onSave={onSave} />);

  type("Acme");
  fireEvent.keyDown(nameBox(), { key: "Enter" });

  await Promise.resolve();
  expect(onSave).not.toHaveBeenCalled();
});

test("an invalid value shows why at the field, keeps the draft and saves nothing", async () => {
  const onSave = vi.fn();
  render(<Harness onSave={onSave} reject={(value) => (value === "" ? "Name is required." : null)} />);

  type("");
  fireEvent.keyDown(nameBox(), { key: "Enter" });

  const error = await screen.findByRole("alert");
  expect(error.textContent).toBe("Name is required.");
  expect(nameBox().getAttribute("aria-invalid")).toBe("true");
  expect(nameBox().getAttribute("aria-describedby")).toBe(error.id);
  expect(nameBox().value).toBe("");
  expect(onSave).not.toHaveBeenCalled();

  fireEvent.change(nameBox(), { target: { value: "Globex" } });
  expect(screen.queryByRole("alert")).toBeNull();
});

test("Escape after an invalid value clears the error with the draft", async () => {
  render(<Harness reject={() => "Not that one."} />);

  type("Globex");
  fireEvent.keyDown(nameBox(), { key: "Enter" });
  await screen.findByRole("alert");
  fireEvent.keyDown(nameBox(), { key: "Escape" });

  expect(screen.queryByRole("alert")).toBeNull();
  expect(nameBox().value).toBe("Acme");
});

test("in multi-line text Enter is a new line and Ctrl+Enter saves", async () => {
  const onSave = vi.fn();
  render(<Harness multiline onSave={onSave} />);

  type("Line one");
  fireEvent.keyDown(nameBox(), { key: "Enter" });
  await Promise.resolve();
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.keyDown(nameBox(), { key: "Enter", ctrlKey: true });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Line one"));
});

test("a field that saves on change saves every change at once", async () => {
  const onSave = vi.fn();
  render(<Harness saveOn="change" onSave={onSave} />);

  type("Globex");

  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Globex"));
});

test("while it holds a draft the field is marked as editing, so a dialog leaves Escape to it", () => {
  render(<Harness />);
  const field = nameBox().closest("[data-slot='inline-field']") as HTMLElement;

  expect(field.hasAttribute("data-editing")).toBe(false);
  type("Globex");
  expect(field.hasAttribute("data-editing")).toBe(true);
});
