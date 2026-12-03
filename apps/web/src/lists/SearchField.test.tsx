import { copy } from "@nextrole/shared";
import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SearchField } from "./SearchField";

const desktopWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = desktopWidth;
});

function Stateful({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState("acme");
  return (
    <SearchField
      value={value}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

function renderSearch({ value = "", onChange = vi.fn() }: { value?: string; onChange?: (value: string) => void } = {}) {
  const view = render(
    <TooltipProvider>
      <SearchField value={value} onChange={onChange} />
      <input aria-label="Other field" />
    </TooltipProvider>,
  );
  const rerender = (next: string) =>
    view.rerender(
      <TooltipProvider>
        <SearchField value={next} onChange={onChange} />
        <input aria-label="Other field" />
      </TooltipProvider>,
    );
  return { box: screen.getByRole("textbox", { name: copy.lists.search.label }), onChange, rerender };
}

test("typing calls back with each new text", () => {
  const { box, onChange } = renderSearch();
  fireEvent.focus(box);
  fireEvent.change(box, { target: { value: "acme" } });

  expect(onChange).toHaveBeenLastCalledWith("acme");
});

test("while typing the box keeps its text though the state lags; once left it shows the state", () => {
  const { box, rerender } = renderSearch();
  box.focus();
  fireEvent.change(box, { target: { value: "a" } });
  fireEvent.change(box, { target: { value: "ac" } });
  rerender("a");
  expect(box).toHaveProperty("value", "ac");

  box.blur();
  rerender("orbit");
  expect(box).toHaveProperty("value", "orbit");
});

test("a change from elsewhere shows in the box though it keeps focus", () => {
  const { box, rerender } = renderSearch();
  box.focus();
  fireEvent.change(box, { target: { value: "zzzz" } });
  rerender("zzzz");
  rerender("");

  expect(box).toHaveProperty("value", "");
  expect(document.activeElement).toBe(box);
});

test("on a phone the keyboard's Search key puts the keyboard away", () => {
  window.innerWidth = 400;
  const { box } = renderSearch();
  box.focus();
  fireEvent.keyDown(box, { key: "Enter" });

  expect(document.activeElement).not.toBe(box);
});

test("Escape and Clear empty the box", () => {
  const onChange = vi.fn();
  render(
    <TooltipProvider>
      <Stateful onChange={onChange} />
    </TooltipProvider>,
  );
  const box = screen.getByRole("textbox", { name: copy.lists.search.label });
  fireEvent.click(screen.getByRole("button", { name: copy.lists.search.clear }));
  expect(onChange).toHaveBeenLastCalledWith("");
  expect(box).toHaveProperty("value", "");
  expect(document.activeElement).toBe(box);

  fireEvent.change(box, { target: { value: "orbit" } });
  fireEvent.keyDown(box, { key: "Escape" });
  expect(onChange).toHaveBeenLastCalledWith("");
  expect(box).toHaveProperty("value", "");
});

test("on a desktop / focuses the box, but not while typing elsewhere", () => {
  const { box } = renderSearch();
  const other = screen.getByRole("textbox", { name: "Other field" });
  other.focus();
  fireEvent.keyDown(other, { key: "/" });
  expect(document.activeElement).toBe(other);

  other.blur();
  fireEvent.keyDown(document.body, { key: "/" });
  expect(document.activeElement).toBe(box);
});

test("/ does nothing while a menu is open", () => {
  const { box } = renderSearch();
  const menu = document.createElement("div");
  menu.setAttribute("role", "menu");
  document.body.append(menu);

  fireEvent.keyDown(document.body, { key: "/" });

  expect(document.activeElement).not.toBe(box);
  menu.remove();
});

test("on a phone / does nothing and no key hint shows", () => {
  window.innerWidth = 400;
  const { box } = renderSearch();
  fireEvent.keyDown(document.body, { key: "/" });

  expect(document.activeElement).not.toBe(box);
  expect(document.querySelector("kbd")).toBeNull();
});

test("Enter, Escape and Clear each settle the search; typing or leaving the box does not", () => {
  const onSettle = vi.fn();
  render(
    <TooltipProvider>
      <SearchField value="" onChange={vi.fn()} onSettle={onSettle} />
    </TooltipProvider>,
  );
  const box = screen.getByRole("textbox", { name: copy.lists.search.label });
  box.focus();
  fireEvent.change(box, { target: { value: "acme" } });
  expect(onSettle).not.toHaveBeenCalled();

  fireEvent.keyDown(box, { key: "Enter" });
  expect(onSettle).toHaveBeenCalledTimes(1);
  fireEvent.keyDown(box, { key: "Escape" });
  expect(onSettle).toHaveBeenCalledTimes(2);
  fireEvent.change(box, { target: { value: "orbit" } });
  fireEvent.click(screen.getByRole("button", { name: copy.lists.search.clear }));
  expect(onSettle).toHaveBeenCalledTimes(3);
  box.blur();
  expect(onSettle).toHaveBeenCalledTimes(3);
});
