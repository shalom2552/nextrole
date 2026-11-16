import { defineSettings } from "@jobtracker/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { segmentedMax } from "./controls/SelectControl";
import { SettingsRows } from "./SettingsRows";
import { WithQueries } from "../test-queries";

const definitions = defineSettings({
  quietDays: {
    kind: "integer",
    label: "Quiet after",
    description: "Waiting on them turns Quiet after this.",
    unit: { one: "day", other: "days" },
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

test("shows each setting with its label, description and unit", () => {
  renderRows();

  expect(quietDays().value).toBe("14");
  expect(screen.getByText("Waiting on them turns Quiet after this.")).toBeDefined();
  expect(screen.getByText("days")).toBeDefined();
  expect(screen.getByRole("switch", { name: "Week starts on Monday" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("radio", { name: "15 minutes" }).getAttribute("aria-checked")).toBe("true");
});

test("the unit is singular for one", () => {
  render(<SettingsRows definitions={definitions} keys={["quietDays"]} values={{ ...values, quietDays: 1 }} onSave={vi.fn(async () => {})} />, { wrapper: WithQueries });

  expect(screen.getByText("day")).toBeDefined();
});

test("has no Save or Cancel button", () => {
  renderRows();

  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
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

test("Escape puts back the saved number", () => {
  const onSave = renderRows();

  typeQuietDays("21");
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

test("a number outside the range is not saved and the box goes back on leaving", async () => {
  const onSave = renderRows();

  typeQuietDays("0");
  expect(quietDays().value).toBe("0");
  fireEvent.keyDown(quietDays(), { key: "Enter" });

  await waitFor(() => expect(quietDays().value).toBe("14"));
  expect(onSave).not.toHaveBeenCalled();
});

test.each(["12a", "-", "1e", " ", "1.5"])("typing %j keeps the text, saves nothing, and reverts on leaving", async (typed) => {
  const onSave = renderRows();

  typeQuietDays(typed);
  expect(quietDays().value).toBe(typed);
  quietDays().blur();

  await waitFor(() => expect(quietDays().value).toBe("14"));
  expect(onSave).not.toHaveBeenCalled();
});

test("an invalid draft does not undo the last valid number", async () => {
  const onSave = renderRows();

  typeQuietDays("30");
  typeQuietDays("30x");
  expect(quietDays().value).toBe("30x");
  quietDays().blur();

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ quietDays: 30 }));
});

test("the number keyboard is asked for", () => {
  renderRows();

  expect(quietDays().getAttribute("inputmode")).toBe("numeric");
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

test("swatches are a radio group named by the setting, one radio per color, the saved one checked", () => {
  renderSwatches();

  const group = screen.getByRole("radiogroup", { name: "Tint" });
  const radios = within(group).getAllByRole("radio");
  expect(radios.map((radio) => radio.getAttribute("aria-label"))).toEqual(["White", "Blue", "Red"]);
  expect(screen.getByRole("radio", { name: "Blue" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("radio", { name: "White" }).getAttribute("aria-checked")).toBe("false");
});

test("each swatch shows its own color", () => {
  renderSwatches();

  const dot = screen.getByRole("radio", { name: "Red" }).firstElementChild as HTMLElement;
  expect(dot.style.getPropertyValue("--primary")).toBe("oklch(0.68 0.17 25)");
});

test("a picked swatch saves its key at once", async () => {
  const onSave = renderSwatches();

  fireEvent.click(screen.getByRole("radio", { name: "Red" }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ tint: "red" }));
});

test("arrow keys move the choice and save it", async () => {
  const onSave = renderSwatches();

  const blue = screen.getByRole("radio", { name: "Blue" });
  blue.focus();
  fireEvent.keyDown(blue, { key: "ArrowRight" });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ tint: "red" }));
  expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Red" }));
});
