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

function renderCard(onSave = vi.fn(async () => {})) {
  render(
    <SettingsCard
      id="pipeline"
      title="Pipeline"
      description="How threads are tracked."
      definitions={definitions}
      keys={["quietDays", "weekStartsMonday", "snapStep"]}
      values={values}
      onSave={onSave}
    />,
  );
  return onSave;
}

const saveButton = () => screen.getByRole("button", { name: "Save" }) as HTMLButtonElement;
const cancelButton = () => screen.getByRole("button", { name: "Cancel" }) as HTMLButtonElement;
const quietDays = () => screen.getByLabelText("Quiet after") as HTMLInputElement;

test("shows each setting with its label, description and unit", () => {
  renderCard();

  expect(screen.getByRole("heading", { name: "Pipeline" })).toBeDefined();
  expect(quietDays().value).toBe("14");
  expect(screen.getByText("Waiting on them turns Quiet after this.")).toBeDefined();
  expect(screen.getByText("days")).toBeDefined();
  expect(screen.getByRole("switch", { name: "Week starts on Monday" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("combobox", { name: "Snap step" }).textContent).toContain("15 minutes");
});

test("Save and Cancel are off until something changes", () => {
  renderCard();

  expect(saveButton().disabled).toBe(true);
  expect(cancelButton().disabled).toBe(true);

  fireEvent.change(quietDays(), { target: { value: "20" } });

  expect(saveButton().disabled).toBe(false);
  expect(cancelButton().disabled).toBe(false);
});

test("Cancel puts back the saved values", () => {
  renderCard();
  fireEvent.change(quietDays(), { target: { value: "20" } });

  fireEvent.click(cancelButton());

  expect(quietDays().value).toBe("14");
  expect(saveButton().disabled).toBe(true);
});

test("Save sends only what changed, of every kind", async () => {
  const onSave = renderCard();

  fireEvent.change(quietDays(), { target: { value: "21" } });
  fireEvent.click(screen.getByRole("switch", { name: "Week starts on Monday" }));
  fireEvent.click(screen.getByRole("combobox", { name: "Snap step" }));
  fireEvent.click(await screen.findByRole("option", { name: "30 minutes" }));
  fireEvent.click(saveButton());

  await waitFor(() => expect(onSave).toHaveBeenCalledWith({ quietDays: 21, weekStartsMonday: false, snapStep: "30" }));
});

test("an invalid value is shown on its field and nothing is saved", () => {
  const onSave = renderCard();

  fireEvent.change(quietDays(), { target: { value: "0" } });
  fireEvent.click(saveButton());

  expect(screen.getByText("Quiet after must be a whole number from 1 to 90.")).toBeDefined();
  expect(quietDays().getAttribute("aria-invalid")).toBe("true");
  expect(onSave).not.toHaveBeenCalled();
});

test("a failed save keeps the edits and shows why", async () => {
  renderCard(vi.fn(async () => Promise.reject(new Error("Server is down."))));

  fireEvent.change(quietDays(), { target: { value: "20" } });
  fireEvent.click(saveButton());

  expect(await screen.findByText("Server is down.")).toBeDefined();
  expect(quietDays().value).toBe("20");
});
