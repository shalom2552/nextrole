import { copy, defineSettings, parseSettingsPatch } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { layoutOf } from "./controls/controls";
import { segmentedMax } from "./controls/SelectControl";
import { SettingsRows } from "./SettingsRows";
import { WithQueries } from "../test-queries";

const definitions = defineSettings({
  quietDays: {
    kind: "integer",
    label: "Quiet after",
    description: "Waiting on them turns Quiet after this.",
    unit: { one: "day", many: "days" },
    min: 1,
    max: 90,
    default: 14,
  },
  weekStartsMonday: { kind: "boolean", label: "Week starts on Monday", default: true },
  snapStep: {
    kind: "select",
    label: "Snap step",
    options: [
      { value: "15", label: "15 minutes" },
      { value: "30", label: "30 minutes" },
    ],
    default: "15",
  },
});
const values = { quietDays: 14, weekStartsMonday: true, snapStep: "15" } as const;

function renderRows(onSave = vi.fn(async (_patch: object) => {})) {
  render(
    <SettingsRows
      definitions={definitions}
      keys={["quietDays", "weekStartsMonday", "snapStep"]}
      values={values}
      onSave={onSave}
    />,
    { wrapper: WithQueries },
  );
  return onSave;
}

const quietDays = () => screen.getByLabelText("Quiet after") as HTMLTextAreaElement;

function typeQuietDays(value: string) {
  quietDays().focus();
  fireEvent.change(quietDays(), { target: { value } });
}

test("shows each setting with its label, description and unit, asks for the number keyboard, and has no Save or Cancel button", () => {
  renderRows();

  expect(quietDays().value).toBe("14");
  expect(quietDays().getAttribute("inputmode")).toBe("numeric");
  expect(screen.getByText("Waiting on them turns Quiet after this.")).toBeDefined();
  expect(screen.getByText("days")).toBeDefined();
  expect(screen.getByRole("switch", { name: "Week starts on Monday" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("radio", { name: "15 minutes" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.queryByRole("button", { name: copy.common.save })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.common.cancel })).toBeNull();
});

test("the unit is singular for one", () => {
  render(<SettingsRows definitions={definitions} keys={["quietDays"]} values={{ ...values, quietDays: 1 }} onSave={vi.fn(async () => {})} />, { wrapper: WithQueries });

  expect(screen.getByText("day")).toBeDefined();
});

test("a typed number saves on Enter, that setting alone", async () => {
  const onSave = renderRows();

  typeQuietDays("21");
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.keyDown(quietDays(), { key: "Enter" });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ quietDays: 21 }));
  expect(onSave).toHaveBeenCalledTimes(1);
});

test("a typed number saves on leaving the field", async () => {
  const onSave = renderRows();

  typeQuietDays("21");
  quietDays().blur();

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ quietDays: 21 }));
});

test.each(["21", "12a"])("Escape after typing %j puts back the saved number and saves nothing", (typed) => {
  const onSave = renderRows();

  typeQuietDays(typed);
  fireEvent.keyDown(quietDays(), { key: "Escape" });

  expect(quietDays().value).toBe("14");
  expect(onSave).not.toHaveBeenCalled();
});

test("a switch saves at once", async () => {
  const onSave = renderRows();

  fireEvent.click(screen.getByRole("switch", { name: "Week starts on Monday" }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ weekStartsMonday: false }));
});

test("a few choices show side by side as a radio group named by the setting", () => {
  renderRows();

  const group = screen.getByRole("radiogroup", { name: "Snap step" });
  expect(within(group).getAllByRole("radio").map((radio) => radio.textContent)).toEqual(["15 minutes", "30 minutes"]);
  expect(screen.queryByRole("combobox", { name: "Snap step" })).toBeNull();
});

test("a choice saves at once, without a toast", async () => {
  const onSave = renderRows();

  fireEvent.click(screen.getByRole("radio", { name: "30 minutes" }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ snapStep: "30" }));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("a choice that failed to save shows why at the group", async () => {
  renderRows(vi.fn(async () => Promise.reject(new ApiError("Server is down.", 503))));

  fireEvent.click(screen.getByRole("radio", { name: "30 minutes" }));

  const reason = await screen.findByText("Server is down.");
  const group = screen.getByRole("radiogroup", { name: "Snap step" });
  expect(group.getAttribute("aria-invalid")).toBe("true");
  expect(group.getAttribute("aria-describedby")?.split(" ")).toContain(reason.id);
});

test("more choices than fit side by side go in a menu", async () => {
  const many = Array.from({ length: segmentedMax + 1 }, (_, i) => ({ value: String(i), label: `Choice ${i}` }));
  const manyDefinitions = defineSettings({ startPage: { kind: "select", label: "Start page", options: many, default: "0" } });
  const onSave = vi.fn(async (_patch: object) => {});
  render(<SettingsRows definitions={manyDefinitions} keys={["startPage"]} values={{ startPage: "0" }} onSave={onSave} />, { wrapper: WithQueries });

  expect(screen.queryByRole("radiogroup")).toBeNull();
  fireEvent.click(screen.getByRole("combobox", { name: "Start page" }));
  fireEvent.click(await screen.findByRole("option", { name: `Choice ${segmentedMax}` }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ startPage: String(segmentedMax) }));
});

test("four side-by-side choices drop under the label and description on a phone; other rows keep their control beside the label", () => {
  const choices = (count: number) => Array.from({ length: count }, (_, i) => ({ value: String(i), label: `Choice ${i}` }));
  const select = (count: number) => ({ kind: "select", label: "Pick", options: choices(count), default: "0" }) as const;

  expect(layoutOf(select(segmentedMax))).toBe("under-on-phone");
  expect(layoutOf(select(3))).toBe("wrap");
  expect(layoutOf(select(segmentedMax + 1))).toBe("wrap");
  expect(layoutOf(definitions.quietDays)).toBe("inline");
  expect(layoutOf(definitions.weekStartsMonday)).toBe("inline");
});

test("on a phone four choices under the label fill the row; three beside the label keep their width", () => {
  const choices = (count: number) => Array.from({ length: count }, (_, i) => ({ value: String(i), label: `Choice ${i}` }));
  const both = defineSettings({
    under: { kind: "select", label: "Under", options: choices(segmentedMax), default: "0" },
    beside: { kind: "select", label: "Beside", options: choices(3), default: "0" },
  });
  render(<SettingsRows definitions={both} keys={["under", "beside"]} values={{ under: "0", beside: "0" }} onSave={vi.fn(async () => {})} />, { wrapper: WithQueries });

  expect(screen.getByRole("radiogroup", { name: "Under" }).closest("[data-fill-row]")).not.toBeNull();
  expect(screen.getByRole("radiogroup", { name: "Beside" }).closest("[data-fill-row]")).toBeNull();
});

const outOfRange = parseSettingsPatch(definitions, { quietDays: 91 });
const rangeError = outOfRange.ok ? "" : (outOfRange.errors.quietDays as string);

test("a number outside the range keeps what was typed, says why and saves nothing", async () => {
  const onSave = renderRows();

  typeQuietDays("91");
  fireEvent.keyDown(quietDays(), { key: "Enter" });

  expect(await screen.findByText(rangeError)).toBeDefined();
  expect(quietDays().value).toBe("91");
  expect(quietDays().getAttribute("aria-invalid")).toBe("true");
  expect(onSave).not.toHaveBeenCalled();
});

test.each(["12a", "-", "1e", "", "1.5"])("leaving %j keeps the text, says why and saves nothing", async (typed) => {
  const onSave = renderRows();

  typeQuietDays(typed);
  quietDays().blur();

  expect(await screen.findByText(rangeError)).toBeDefined();
  expect(quietDays().value).toBe(typed);
  expect(onSave).not.toHaveBeenCalled();
});

test("the error stays while the number is still refused, and Enter keeps the field", async () => {
  renderRows();
  typeQuietDays("91");
  fireEvent.keyDown(quietDays(), { key: "Enter" });
  await screen.findByText(rangeError);

  fireEvent.change(quietDays(), { target: { value: "95" } });
  expect(screen.getByText(rangeError)).toBeDefined();
  fireEvent.keyDown(quietDays(), { key: "Enter" });

  expect(document.activeElement).toBe(quietDays());
  fireEvent.change(quietDays(), { target: { value: "30" } });
  expect(screen.queryByText(rangeError)).toBeNull();
});

test("fixing the number saves it and the error goes", async () => {
  const onSave = renderRows();
  typeQuietDays("91");
  quietDays().blur();
  await screen.findByText(rangeError);

  typeQuietDays("30");
  quietDays().blur();

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ quietDays: 30 }));
  expect(screen.queryByText(rangeError)).toBeNull();
});

test("a failed save keeps the edit and shows why", async () => {
  renderRows(vi.fn(async () => Promise.reject(new ApiError("Server is down.", 503))));

  typeQuietDays("20");
  fireEvent.keyDown(quietDays(), { key: "Enter" });

  expect(await screen.findByText("Server is down.")).toBeDefined();
  expect(quietDays().value).toBe("20");
});

const swatchDefinitions = defineSettings({
  tint: {
    kind: "swatch",
    label: "Tint",
    swatches: [
      { value: "white", label: "White", color: { dark: "oklch(0.9 0 0)" } },
      { value: "blue", label: "Blue", color: { dark: "oklch(0.7 0.14 255)" } },
      { value: "red", label: "Red", color: { dark: "oklch(0.68 0.17 25)" } },
    ],
    default: "white",
  },
});

function renderSwatches(onSave = vi.fn(async (_patch: object) => {})) {
  render(<SettingsRows definitions={swatchDefinitions} keys={["tint"]} values={{ tint: "blue" }} onSave={onSave} />, { wrapper: WithQueries });
  return onSave;
}

const tint = () => screen.getByRole("combobox", { name: "Tint" });

test("the color shows as a menu with the saved color's dot and name", () => {
  renderSwatches();

  expect(tint().textContent).toBe("Blue");
  const dot = tint().querySelector<HTMLElement>("[data-slot=color-dot]");
  expect(dot?.style.getPropertyValue("--option-color")).toBe("oklch(0.7 0.14 255)");
});

test("the menu lists each color with its own dot, the saved one checked", async () => {
  renderSwatches();

  fireEvent.click(tint());

  const options = await screen.findAllByRole("option");
  expect(options.map((option) => option.textContent)).toEqual(["White", "Blue", "Red"]);
  expect(options.map((option) => option.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
  const red = options[2]?.querySelector<HTMLElement>("[data-slot=color-dot]");
  expect(red?.style.getPropertyValue("--option-color")).toBe("oklch(0.68 0.17 25)");
});

test("a picked color saves its key at once and closes the menu", async () => {
  const onSave = renderSwatches();

  fireEvent.click(tint());
  fireEvent.click(await screen.findByRole("option", { name: "Red" }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ tint: "red" }));
  await waitFor(() => expect(screen.queryByRole("option")).toBeNull());
});

test("on a phone the colors open in a sheet titled by the setting", async () => {
  const desktopWidth = window.innerWidth;
  window.innerWidth = 400;
  try {
    const onSave = renderSwatches();

    fireEvent.click(tint());

    const sheet = await screen.findByRole("dialog", { name: "Tint" });
    fireEvent.click(within(sheet).getByRole("option", { name: "White" }));
    await waitFor(() => expect(onSave).toHaveBeenCalledWith({ tint: "white" }));
  } finally {
    window.innerWidth = desktopWidth;
  }
});

test("a setting's description shows under its name and describes its control", () => {
  renderRows();

  const help = screen.getByText(definitions.quietDays.description as string);
  expect(quietDays().getAttribute("aria-describedby")?.split(" ")).toContain(help.id);
});

test("a choice setting shows the same help whichever choice is picked", () => {
  const motion = defineSettings({
    motion: {
      kind: "select",
      label: "Motion",
      description: "General help.",
      options: [
        { value: "system", label: "System" },
        { value: "off", label: "Off" },
      ],
      default: "system",
    },
  });
  const { rerender } = render(<SettingsRows definitions={motion} keys={["motion"]} values={{ motion: "system" }} onSave={vi.fn(async () => {})} />, { wrapper: WithQueries });
  expect(screen.getByRole("radiogroup", { name: "Motion" }).getAttribute("aria-describedby")).toContain(screen.getByText("General help.").id);

  rerender(<SettingsRows definitions={motion} keys={["motion"]} values={{ motion: "off" }} onSave={vi.fn(async () => {})} />);
  expect(screen.getByText("General help.")).toBeDefined();
});
