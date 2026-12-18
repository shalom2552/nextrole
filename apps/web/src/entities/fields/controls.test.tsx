import { applicationType, copy, dayOf, type EntityType, readDate, resolveEntityType } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { installLayers } from "../../components/history-layers";
import { EntityInlineField } from "../EntityInlineField";
import { DateControl, EmailControl, PhoneControl, TextControl, UrlControl } from "./controls";
import { WithQueries } from "../../test-queries";

const noop = () => {};
const saved = async () => null;

test("an email field asks for the email keyboard and no autofill", () => {
  render(<EmailControl id="email" name="organizations-email" field={{ key: "email", label: "Email", kind: "email" }} value={null} invalid={false} onChange={noop} />);
  const input = screen.getByRole("textbox");
  expect(input.tagName).toBe("TEXTAREA");
  expect(input.getAttribute("inputmode")).toBe("email");
  expect(input.getAttribute("autocomplete")).toBe("off");
  expect(input.getAttribute("autocapitalize")).toBe("none");
  expect(input.getAttribute("spellcheck")).toBe("false");
});

test("a website field asks for the url keyboard and no autofill", () => {
  render(<UrlControl id="site" name="organizations-website" field={{ key: "website", label: "Website", kind: "url" }} value={null} invalid={false} onChange={noop} />);
  const input = screen.getByRole("textbox");
  expect(input.getAttribute("inputmode")).toBe("url");
  expect(input.getAttribute("autocomplete")).toBe("off");
  expect(input.getAttribute("autocorrect")).toBe("off");
});

test("a text field turns autofill and the spelling underline off", () => {
  render(<TextControl id="name" name="organizations-name" field={{ key: "name", label: "Name", kind: "text" }} value={null} invalid={false} onChange={noop} />);
  const input = screen.getByRole("textbox");
  expect(input.getAttribute("autocomplete")).toBe("off");
  expect(input.getAttribute("spellcheck")).toBe("false");
});

test("a website's open button sits after its box, not inside it", () => {
  render(
    <TooltipProvider>
      <UrlControl id="site" name="organizations-website" field={{ key: "website", label: "Website", kind: "url" }} value="https://acme.com" invalid={false} onChange={noop} />
    </TooltipProvider>,
  );
  const open = screen.getByRole("link", { name: copy.records.fields.openLink("Website") });
  expect(screen.getByRole("textbox").nextElementSibling).toBe(open);
});

test("a link in place reads without its scheme until focused, then shows all of it", () => {
  render(
    <TooltipProvider>
      <UrlControl id="site" name="organizations-website" field={{ key: "website", label: "Website", kind: "url" }} value="https://acme.com" invalid={false} inPlace onChange={noop} />
    </TooltipProvider>,
  );
  const input = screen.getByRole("textbox") as HTMLTextAreaElement;
  expect(input.value).toBe("acme.com");

  fireEvent.focus(input);
  expect(input.value).toBe("https://acme.com");

  fireEvent.blur(input);
  expect(input.value).toBe("acme.com");
});

test("a phone's call button is named by the number it calls", () => {
  render(
    <TooltipProvider>
      <PhoneControl id="phone" name="contacts-phone" field={{ key: "phone", label: "Phone", kind: "phone" }} value="+1 555 123 4567" invalid={false} onChange={noop} />
    </TooltipProvider>,
  );
  expect(screen.getByRole("link", { name: copy.records.fields.callLink("+1 555 123 4567") }).getAttribute("href")).toMatch(/^tel:/);
});

const applied = { key: "applied", label: "Applied", kind: "date" } as const;

function DateForm({ initial, onChange }: { initial: string | null; onChange: (value: unknown) => void }) {
  const [value, setValue] = useState<unknown>(initial);
  return (
    <TooltipProvider>
      <label htmlFor="applied">Applied</label>
      <DateControl
        id="applied"
        name="jobs-applied"
        field={applied}
        value={value}
        invalid={false}
        onChange={(next) => {
          onChange(next);
          setValue(next);
        }}
      />
    </TooltipProvider>
  );
}

test("an empty date has no clear button", () => {
  render(<DateForm initial={null} onChange={noop} />);
  expect(screen.queryByRole("button", { name: copy.records.fields.clear("Applied") })).toBeNull();
});

test("a set date clears from the button after it, and focus goes back to the input", () => {
  const onChange = vi.fn();
  render(<DateForm initial="2026-11-01" onChange={onChange} />);
  const input = screen.getByLabelText("Applied") as HTMLInputElement;
  const clear = screen.getByRole("button", { name: copy.records.fields.clear("Applied") });
  expect(input.nextElementSibling).toBe(clear);

  fireEvent.click(clear);

  expect(onChange).toHaveBeenLastCalledWith(null);
  expect(input.value).toBe("");
  expect(document.activeElement).toBe(input);
  expect(screen.queryByRole("button", { name: copy.records.fields.clear("Applied") })).toBeNull();
});

test("an empty date shows its mm/dd/yyyy as a placeholder, a set one as its value", () => {
  render(<DateForm initial={null} onChange={noop} />);
  const input = screen.getByLabelText("Applied") as HTMLInputElement;
  expect(input.dataset.empty).toBe("true");

  fireEvent.change(input, { target: { value: "2026-11-01" } });

  expect(input.dataset.empty).toBeUndefined();
});

test("a date with a time marks itself empty too", () => {
  render(
    <TooltipProvider>
      <label htmlFor="met">Met</label>
      <DateControl id="met" name="jobs-met" field={{ ...applied, time: true }} value={null} invalid={false} onChange={noop} />
    </TooltipProvider>,
  );
  const input = screen.getByLabelText("Met") as HTMLInputElement;

  expect(input.dataset.empty).toBe("true");
});

test("clearing a date in place saves at once", async () => {
  const onSave = vi.fn(async () => null);
  render(
    <TooltipProvider>
      <EntityInlineField type={{ slug: "jobs" } as EntityType} id="applied" field={{ ...applied, time: true }} value="2026-11-01T09:00:00.000Z" onSave={onSave} />
    </TooltipProvider>,
    { wrapper: WithQueries },
  );

  fireEvent.click(screen.getByRole("button", { name: copy.records.fields.clear("Applied") }));

  expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ key: "applied" }), null);
});

test("a date in place reads in words at rest, as lists show it, and its box takes over once focused, the words kept unseen so the box keeps its width", () => {
  render(
    <TooltipProvider>
      <EntityInlineField type={{ slug: "jobs" } as EntityType} id="applied" field={applied} value="2026-11-01" onSave={saved} />
      <EntityInlineField type={{ slug: "jobs" } as EntityType} id="met" field={{ ...applied, key: "met", label: "Met", time: true }} value="2026-11-01T09:30:00.000Z" onSave={saved} />
    </TooltipProvider>,
    { wrapper: WithQueries },
  );
  const day = document.getElementById("applied") as HTMLInputElement;
  const words = () => [...document.querySelectorAll("[data-worded] > [data-slot=date-words]")].map((span) => span.textContent);
  expect(words()).toEqual([readDate("2026-11-01", dayOf(new Date())), readDate("2026-11-01T09:30:00.000Z", dayOf(new Date()), { time: true })]);
  expect(day.value).toBe("2026-11-01");

  fireEvent.focus(day);

  expect(words()).toEqual([readDate("2026-11-01T09:30:00.000Z", dayOf(new Date()), { time: true })]);
  expect(day.parentElement?.querySelector("[data-slot=date-words]")?.className).toContain("invisible");
  fireEvent.blur(day);
  expect(words()).toHaveLength(2);
});

const salaryField = {
  id: "0190a1b2-0000-7000-8000-000000000001",
  entityType: "applications",
  label: "Salary",
  kind: "salary",
  position: 0,
  showInTable: true,
  showOnCards: false,
  showOnCalendar: false,
} as const;
const salaryType = resolveEntityType(applicationType, [salaryField]);
const salary = salaryType.fields.find((field) => field.key === salaryField.id) as EntityType["fields"][number];

function renderSalary(value: unknown, type: EntityType = salaryType, field: EntityType["fields"][number] = salary) {
  const onSave = vi.fn(async () => null);
  render(
    <TooltipProvider>
      <label htmlFor="salary">Salary</label>
      <EntityInlineField type={type} id="salary" field={field} value={value} onSave={onSave} />
    </TooltipProvider>,
    { wrapper: WithQueries },
  );
  return onSave;
}

function typeAmount(text: string) {
  const amount = screen.getByLabelText("Salary");
  act(() => amount.focus());
  fireEvent.change(amount, { target: { value: text } });
}

test("a salary's amount saves on Enter with its period", async () => {
  const onSave = renderSalary({ amount: 85000, period: "year" });

  typeAmount("90000");
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByLabelText("Salary"), { key: "Enter" });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(salary, { amount: 90000, period: "year" }));
});

test("a salary's amount reads with thousands separators, and edits as plain digits", () => {
  renderSalary({ amount: 85000, period: "year" });
  const amount = screen.getByLabelText("Salary") as HTMLInputElement;
  expect(amount.value).toBe("85,000");

  act(() => amount.focus());

  expect(amount.value).toBe("85000");
});

test("a salary's period saves as it is picked", async () => {
  const onSave = renderSalary({ amount: 7000, period: "year" });

  fireEvent.click(screen.getByRole("combobox", { name: copy.records.fields.salaryPeriod("Salary") }));
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.fixed.salaryPeriods.month }));

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(salary, { amount: 7000, period: "month" }));
});

test("on a phone a salary's period opens a sheet, and Back closes it", async () => {
  const width = window.innerWidth;
  window.innerWidth = 500;
  try {
    const onSave = vi.fn(async () => null);
    const root = createRootRoute({
      component: () => (
        <TooltipProvider>
          <label htmlFor="salary">Salary</label>
          <EntityInlineField type={salaryType} id="salary" field={salary} value={{ amount: 7000, period: "year" }} onSave={onSave} />
        </TooltipProvider>
      ),
    });
    const router = createRouter({ routeTree: root, history: createMemoryHistory() });
    installLayers(router);
    render(<RouterProvider router={router} />, { wrapper: WithQueries });
    const periodLabel = copy.records.fields.salaryPeriod("Salary");

    fireEvent.click(await screen.findByRole("combobox", { name: periodLabel }));

    const sheet = await screen.findByRole("dialog", { name: periodLabel });
    expect(sheet.getAttribute("data-slot")).toBe("drawer-content");
    await waitFor(() => expect(router.history.location.state.__TSR_index).toBe(1));
    act(() => router.history.go(-1));
    await waitFor(() => expect(sheet.getAttribute("data-state")).toBe("closed"));
  } finally {
    window.innerWidth = width;
  }
});

test("an empty salary keeps the period picked for the amount typed next, and saves nothing until then", async () => {
  const onSave = renderSalary(null);

  fireEvent.click(screen.getByRole("combobox", { name: copy.records.fields.salaryPeriod("Salary") }));
  fireEvent.click(await screen.findByRole("option", { name: copy.optionLists.fixed.salaryPeriods.month }));
  expect(onSave).not.toHaveBeenCalled();
  typeAmount("7000");
  fireEvent.keyDown(screen.getByLabelText("Salary"), { key: "Enter" });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(salary, { amount: 7000, period: "month" }));
});

test("emptying a salary's amount saves no salary", async () => {
  const onSave = renderSalary({ amount: 7000, period: "month" });

  typeAmount("");
  fireEvent.keyDown(screen.getByLabelText("Salary"), { key: "Enter" });

  await waitFor(() => expect(onSave).toHaveBeenCalledWith(salary, null));
});
