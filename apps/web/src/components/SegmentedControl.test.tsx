import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Columns3Icon, Table2Icon } from "lucide-react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SegmentedControl } from "./SegmentedControl";
import { SettingRow } from "./SettingRow";

const options = [
  { value: "system", label: "System" },
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
] as const;

function renderControl(value: "system" | "on" | "off" = "on", onChange = vi.fn()) {
  render(<SegmentedControl label="Reduce motion" options={options} value={value} onChange={onChange} />);
  return onChange;
}

const thumb = () => document.querySelector<HTMLElement>('[data-slot="sliding-thumb"]');

function slideSpy(progress: number | null = null) {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const at = options.findIndex((option) => option.value === this.getAttribute("value"));
    return DOMRect.fromRect({ x: 40 * at, y: 0, width: 36, height: 28 });
  });
  const cancel = vi.fn();
  const animate = vi.fn((_keyframes: Keyframe[]) => ({ effect: { getComputedTiming: () => ({ progress }) }, cancel, pause: vi.fn(), addEventListener: vi.fn(), startTime: null }));
  Object.defineProperty(HTMLElement.prototype, "animate", { configurable: true, value: animate });
  return animate;
}

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "animate");
  delete document.documentElement.dataset.motion;
});

test("is a radio group named by its label, one radio per choice, the value checked", () => {
  renderControl();

  const group = screen.getByRole("radiogroup", { name: "Reduce motion" });
  const radios = within(group).getAllByRole("radio");
  expect(radios.map((radio) => radio.textContent)).toEqual(["System", "On", "Off"]);
  expect(radios.map((radio) => radio.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
});

test("a tapped choice is chosen", () => {
  const onChange = renderControl();

  fireEvent.click(screen.getByRole("radio", { name: "Off" }));

  expect(onChange).toHaveBeenCalledWith("off");
});

test("arrow keys move to the next choice and choose it", async () => {
  const onChange = renderControl();

  const on = screen.getByRole("radio", { name: "On" });
  on.focus();
  fireEvent.keyDown(on, { key: "ArrowRight" });

  await waitFor(() => expect(onChange).toHaveBeenCalledWith("off"));
  expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Off" }));
});

test("an arrow key chooses at once, even when the key is let go before anything else runs", () => {
  const onChange = renderControl();

  const on = screen.getByRole("radio", { name: "On" });
  on.focus();
  fireEvent.keyDown(on, { key: "ArrowRight" });
  fireEvent.keyUp(on, { key: "ArrowRight" });

  expect(onChange).toHaveBeenCalledTimes(1);
  expect(onChange).toHaveBeenCalledWith("off");
  expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Off" }));
});

test("arrow keys wrap round the ends, up and left go back, down and right go on", () => {
  const onChange = vi.fn();
  const { rerender } = render(<SegmentedControl label="Reduce motion" options={options} value="off" onChange={onChange} />);

  const press = (name: string, key: string) => {
    const radio = screen.getByRole("radio", { name });
    radio.focus();
    fireEvent.keyDown(radio, { key });
    fireEvent.keyUp(radio, { key });
  };
  press("Off", "ArrowRight");
  expect(onChange).toHaveBeenLastCalledWith("system");

  rerender(<SegmentedControl label="Reduce motion" options={options} value="system" onChange={onChange} />);
  press("System", "ArrowLeft");
  expect(onChange).toHaveBeenLastCalledWith("off");
  press("System", "ArrowUp");
  expect(onChange).toHaveBeenLastCalledWith("off");
  press("System", "ArrowDown");
  expect(onChange).toHaveBeenLastCalledWith("on");
  expect(onChange).toHaveBeenCalledTimes(4);
});

test("an arrow key in a disabled control chooses nothing", () => {
  const onChange = vi.fn();
  render(<SegmentedControl label="Reduce motion" options={options} value="on" disabled onChange={onChange} />);

  fireEvent.keyDown(screen.getByRole("radio", { name: "On" }), { key: "ArrowRight" });

  expect(onChange).not.toHaveBeenCalled();
});

test("the thumb sits in the chosen choice, hidden from screen readers, placed by CSS with nothing measured, and follows a new value", () => {
  const { rerender } = render(<SegmentedControl label="Reduce motion" options={options} value="on" onChange={vi.fn()} />);

  expect(thumb()?.closest('[role="radio"]')).toBe(screen.getByRole("radio", { name: "On" }));
  expect(thumb()?.getAttribute("aria-hidden")).toBe("true");
  expect(thumb()?.getAttribute("style") ?? "").toBe("");

  rerender(<SegmentedControl label="Reduce motion" options={options} value="off" onChange={vi.fn()} />);
  expect(thumb()?.closest('[role="radio"]')).toBe(screen.getByRole("radio", { name: "Off" }));
  expect(thumb()?.style.left).toBe("");
});

test("a new value slides the thumb from the choice it left", () => {
  const animate = slideSpy();
  const { rerender } = render(<SegmentedControl label="Reduce motion" options={options} value="on" onChange={vi.fn()} />);
  expect(animate).not.toHaveBeenCalled();

  rerender(<SegmentedControl label="Reduce motion" options={options} value="off" onChange={vi.fn()} />);

  expect(animate).toHaveBeenCalledOnce();
  expect(animate.mock.calls[0]?.[0]).toEqual([
    { translate: "-40px 0px", scale: "1 1" },
    { translate: "0px 0px", scale: "1 1" },
  ]);
});

test("a choice made mid-slide starts from where the thumb is drawn", () => {
  const animate = slideSpy(0.5);
  const { rerender } = render(<SegmentedControl label="Reduce motion" options={options} value="system" onChange={vi.fn()} />);
  rerender(<SegmentedControl label="Reduce motion" options={options} value="on" onChange={vi.fn()} />);

  rerender(<SegmentedControl label="Reduce motion" options={options} value="off" onChange={vi.fn()} />);

  expect(animate.mock.calls[1]?.[0]?.[0]).toEqual({ translate: "-60px 0px", scale: "1 1" });
});

test("with motion reduced the thumb jumps", () => {
  const animate = slideSpy();
  document.documentElement.dataset.motion = "reduce";
  const { rerender } = render(<SegmentedControl label="Reduce motion" options={options} value="on" onChange={vi.fn()} />);

  rerender(<SegmentedControl label="Reduce motion" options={options} value="off" onChange={vi.fn()} />);

  expect(animate).not.toHaveBeenCalled();
  expect(thumb()?.closest('[role="radio"]')).toBe(screen.getByRole("radio", { name: "Off" }));
});

test("a value none of the choices hold checks nothing and shows no thumb", () => {
  render(<SegmentedControl label="Reduce motion" options={options} value={"gone" as "on"} onChange={vi.fn()} />);

  expect(screen.getAllByRole("radio").every((radio) => radio.getAttribute("aria-checked") === "false")).toBe(true);
  expect(thumb()).toBeNull();
});

test("an invalid value marks the group and points at the reason", () => {
  render(<SegmentedControl label="Reduce motion" options={options} value="on" invalid describedBy="why" onChange={vi.fn()} />);

  const group = screen.getByRole("radiogroup", { name: "Reduce motion" });
  expect(group.getAttribute("aria-invalid")).toBe("true");
  expect(group.getAttribute("aria-describedby")).toBe("why");
});

test("in a setting row, the field's nudge for a direct checkbox or radio does not reach the choices", () => {
  render(
    <SettingRow label="Reduce motion" description="Fewer animations." layout="wrap">
      <SegmentedControl label="Reduce motion" options={options} value="on" onChange={vi.fn()} />
    </SettingRow>,
  );

  const field = screen.getByRole("radiogroup").closest('[data-slot="field"]');
  expect(field?.className).not.toMatch(/role=radio/);
});

test("a choice with an icon shows only the icon, keeps its label as its name and shows it as a tip", async () => {
  render(
    <TooltipProvider>
      <SegmentedControl
        label="Layout"
        options={[
          { value: "table", label: "Rows", icon: Table2Icon },
          { value: "kanban", label: "Columns", icon: Columns3Icon },
        ]}
        value="table"
        onChange={vi.fn()}
      />
    </TooltipProvider>,
  );

  const kanban = screen.getByRole("radio", { name: "Columns" });
  expect(kanban.textContent).toBe("");
  expect(kanban.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  expect(screen.getByRole("radio", { name: "Rows" }).getAttribute("data-state")).toBe("checked");
  expect(kanban.getAttribute("data-state")).toBe("unchecked");

  fireEvent.pointerMove(kanban, { pointerType: "mouse" });
  expect((await screen.findByRole("tooltip")).textContent).toBe("Columns");
});

test("a disabled control can't be changed", () => {
  const onChange = vi.fn();
  render(<SegmentedControl label="Reduce motion" options={options} value="on" disabled onChange={onChange} />);

  fireEvent.click(screen.getByRole("radio", { name: "Off" }));

  expect(onChange).not.toHaveBeenCalled();
  expect(screen.getAllByRole("radio").every((radio) => radio.hasAttribute("disabled"))).toBe(true);
});
