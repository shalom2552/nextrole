import { defineSettings } from "@jobtracker/shared";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import { SettingsCard } from "./SettingsCard";

const definitions = defineSettings({
  quietDays: {
    kind: "integer",
    label: "Quiet after",
    description: "Waiting on them turns Quiet after this.",
    unit: "days",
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

function renderCard(onSave = vi.fn(async (_patch: object) => {})) {
  render(
    <SettingsCard
      title="Pipeline"
      definitions={definitions}
      keys={["quietDays", "weekStartsMonday", "snapStep"]}
      values={values}
      onSave={onSave}
    />,
  );
  return onSave;
}

const quietDays = () => screen.getByLabelText("Quiet after") as HTMLInputElement;

function typeQuietDays(value: string) {
  quietDays().focus();
  fireEvent.change(quietDays(), { target: { value } });
}

test("shows each setting with its label, description and unit", () => {
  renderCard();

  expect(screen.getByRole("heading", { name: "Pipeline" })).toBeDefined();
  expect(quietDays().value).toBe("14");
  expect(screen.getByText("Waiting on them turns Quiet after this.")).toBeDefined();
  expect(screen.getByText("days")).toBeDefined();
  expect(screen.getByRole("switch", { name: "Week starts on Monday" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("combobox", { name: "Snap step" }).textContent).toContain("15 minutes");
});

test("has no Save or Cancel button", () => {
  renderCard();

  expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
});

test("a typed number saves on Enter, that setting alone", async () => {
  const onSave = renderCard();

  typeQuietDays("21");
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.keyDown(quietDays(), { key: "Enter" });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ quietDays: 21 }));
  expect(onSave).toHaveBeenCalledTimes(1);
});

test("a typed number saves on leaving the field", async () => {
  const onSave = renderCard();

  typeQuietDays("21");
  quietDays().blur();

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ quietDays: 21 }));
});

test("Escape puts back the saved number", () => {
  const onSave = renderCard();

  typeQuietDays("21");
  fireEvent.keyDown(quietDays(), { key: "Escape" });

  expect(quietDays().value).toBe("14");
  expect(onSave).not.toHaveBeenCalled();
});

test("a switch saves at once", async () => {
  const onSave = renderCard();

  fireEvent.click(screen.getByRole("switch", { name: "Week starts on Monday" }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ weekStartsMonday: false }));
});

test("a choice saves at once", async () => {
  const onSave = renderCard();

  fireEvent.click(screen.getByRole("combobox", { name: "Snap step" }));
  fireEvent.click(await screen.findByRole("option", { name: "30 minutes" }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ snapStep: "30" }));
});

test("an invalid value is shown on its field and nothing is saved", async () => {
  const onSave = renderCard();

  typeQuietDays("0");
  fireEvent.keyDown(quietDays(), { key: "Enter" });

  expect(await screen.findByText("Quiet after must be a whole number from 1 to 90.")).toBeDefined();
  expect(quietDays().getAttribute("aria-invalid")).toBe("true");
  expect(onSave).not.toHaveBeenCalled();
});

test("a failed save keeps the edit and shows why", async () => {
  renderCard(vi.fn(async () => Promise.reject(new Error("Server is down."))));

  typeQuietDays("20");
  fireEvent.keyDown(quietDays(), { key: "Enter" });

  expect(await screen.findByText("Server is down.")).toBeDefined();
  expect(quietDays().value).toBe("20");
});
