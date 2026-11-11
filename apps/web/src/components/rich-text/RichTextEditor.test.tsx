import type { RichTextDoc } from "@jobtracker/shared";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { RichTextEditor } from "./RichTextEditor";

function notes(...lines: string[]): RichTextDoc {
  return { type: "doc", content: lines.map((line) => ({ type: "paragraph", content: [{ type: "text", text: line }] })) };
}

function Harness({ initial, onChange }: { initial: RichTextDoc | null; onChange: (doc: RichTextDoc | null) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <RichTextEditor
      label="Notes"
      value={value}
      onChange={(doc) => {
        setValue(doc);
        onChange(doc);
      }}
    />
  );
}

function renderEditor(initial: RichTextDoc | null) {
  const onChange = vi.fn();
  const view = render(<Harness initial={initial} onChange={onChange} />);
  return { onChange, view, textbox: screen.getByRole("textbox", { name: "Notes" }) };
}

function selectAll(textbox: HTMLElement) {
  act(() => textbox.focus());
  fireEvent.keyDown(textbox, { key: "a", ctrlKey: true });
}

test("shows the notes it is given", () => {
  const { textbox } = renderEditor(notes("Met Dana", "Follow up Friday"));

  expect(textbox.textContent).toBe("Met DanaFollow up Friday");
});

test("the toolbar bolds the selection and shows it as pressed", async () => {
  const { textbox, onChange } = renderEditor(notes("Met Dana"));

  selectAll(textbox);
  fireEvent.click(screen.getByRole("button", { name: "Bold" }));

  expect(onChange).toHaveBeenLastCalledWith({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: "Met Dana", marks: [{ type: "bold" }] }] }],
  });
  await waitFor(() => expect(screen.getByRole("button", { name: "Bold" }).getAttribute("aria-pressed")).toBe("true"));
});

test.each([
  ["Bullet list", "bulletList"],
  ["Numbered list", "orderedList"],
  ["Quote", "blockquote"],
])("the toolbar's %s button wraps the paragraph", (name, type) => {
  const { textbox, onChange } = renderEditor(notes("Salary"));

  selectAll(textbox);
  fireEvent.click(screen.getByRole("button", { name }));

  expect(onChange.mock.lastCall?.[0].content[0].type).toBe(type);
});

test("clearing every line reports no notes", () => {
  const { textbox, onChange } = renderEditor(notes("Met Dana"));

  selectAll(textbox);
  fireEvent.keyDown(textbox, { key: "Backspace" });

  expect(onChange).toHaveBeenLastCalledWith(null);
});

test("a new value from outside replaces the content without reporting a change", () => {
  const onChange = vi.fn();
  const { rerender } = render(<RichTextEditor label="Notes" value={notes("Met Dana")} onChange={onChange} />);

  rerender(<RichTextEditor label="Notes" value={notes("Offer in hand")} onChange={onChange} />);

  expect(screen.getByRole("textbox", { name: "Notes" }).textContent).toBe("Offer in hand");
  expect(onChange).not.toHaveBeenCalled();
});
