import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { InlineField } from "./InlineField";
import { LineInput } from "./LineInput";

function Box({ onSubmit = vi.fn(), onChange = vi.fn() }: { onSubmit?: () => void; onChange?: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <LineInput
        aria-label="Name"
        value={value}
        onChange={(event) => {
          setValue(event.target.value);
          onChange(event.target.value);
        }}
      />
      <button type="submit">Save</button>
    </form>
  );
}

const box = () => screen.getByRole("textbox", { name: "Name" }) as HTMLTextAreaElement;

test("it is one row, does not wrap, and keeps the textbox role", () => {
  render(<Box />);
  expect(box().rows).toBe(1);
  expect(box().getAttribute("wrap")).toBe("off");
  expect(box().getAttribute("aria-multiline")).toBe("false");
});

test("Enter submits the form and adds no line break", () => {
  const onSubmit = vi.fn();
  render(<Box onSubmit={onSubmit} />);
  fireEvent.change(box(), { target: { value: "Acme" } });
  const notPrevented = fireEvent.keyDown(box(), { key: "Enter" });
  expect(notPrevented).toBe(false);
  expect(onSubmit).toHaveBeenCalledTimes(1);
  expect(box().value).toBe("Acme");
});

test("Enter that the caller handled does not submit the form", () => {
  const onSubmit = vi.fn();
  render(
    <form onSubmit={onSubmit}>
      <LineInput aria-label="Name" onKeyDown={(event) => event.preventDefault()} />
      <button type="submit">Save</button>
    </form>,
  );
  fireEvent.keyDown(box(), { key: "Enter" });
  expect(onSubmit).not.toHaveBeenCalled();
});

test("Enter while composing text does nothing", () => {
  const onSubmit = vi.fn();
  render(<Box onSubmit={onSubmit} />);
  const notPrevented = fireEvent.keyDown(box(), { key: "Enter", isComposing: true });
  expect(notPrevented).toBe(true);
  expect(onSubmit).not.toHaveBeenCalled();
});

test("Enter that confirms Safari's text composition (keyCode 229) does nothing", () => {
  const onSubmit = vi.fn();
  render(<Box onSubmit={onSubmit} />);
  const notPrevented = fireEvent.keyDown(box(), { key: "Enter", keyCode: 229 });
  expect(notPrevented).toBe(true);
  expect(onSubmit).not.toHaveBeenCalled();
});

test("pasted line breaks become spaces", () => {
  const onChange = vi.fn();
  render(<Box onChange={onChange} />);
  fireEvent.change(box(), { target: { value: "one\ntwo\r\nthree" } });
  expect(onChange).toHaveBeenLastCalledWith("one two three");
  expect(box().value).toBe("one two three");
});

test("Enter in an inline field saves it, as it does for an input", async () => {
  const onSave = vi.fn(() => null);
  render(
    <InlineField value="Acme" onSave={onSave}>
      {(field) => <LineInput id={field.id} aria-label="Name" value={field.value} onChange={(event) => field.onChange(event.target.value)} />}
    </InlineField>,
  );
  box().focus();
  fireEvent.change(box(), { target: { value: "Globex" } });
  fireEvent.keyDown(box(), { key: "Enter" });
  await waitFor(() => expect(onSave).toHaveBeenCalledWith("Globex"));
  expect(document.activeElement).not.toBe(box());
});
