import { copy } from "@nextrole/shared";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { Building2 } from "lucide-react";
import type { ReactNode } from "react";
import { expect, test } from "vitest";
import { RecordFact, RecordLayout, RecordProperties, RecordProperty, RecordSection, RecordSectionEmpty } from "./RecordLayout";

function renderWithRouter(ui: ReactNode) {
  const router = createRouter({ routeTree: createRootRoute({ component: () => ui }), history: createMemoryHistory() });
  render(<RouterProvider router={router} />);
}

test("the parts sit in order: name, facts, notes, then the record's own content", () => {
  const { container } = render(
    <RecordLayout icon={Building2} name={<p>Name</p>} facts={<p>Fact</p>} notes={<p>Notes</p>}>
      <p>Content</p>
    </RecordLayout>,
  );

  expect([...container.querySelectorAll("p")].map((part) => part.textContent)).toEqual(["Name", "Fact", "Notes", "Content"]);
});

test("a person's initials take the icon's place", () => {
  const { container } = render(<RecordLayout icon={Building2} initials="LH" name={<p>Lena Hartmann</p>} />);

  expect(container.querySelector("[aria-hidden]")?.textContent).toBe("LH");
  expect(container.querySelector("svg")).toBeNull();
});

test("with no facts, their line is left out", () => {
  const { container } = render(<RecordLayout icon={Building2} name={<p>Name</p>} />);

  expect(container.querySelector('[data-slot="record-facts"]')).toBeNull();
  expect(container.querySelectorAll("p")).toHaveLength(1);
});

test("a header value is named by its label without showing it; a property shows its label", () => {
  render(
    <RecordProperties title="Details">
      <RecordFact label="Location" htmlFor="location">
        <input id="location" />
      </RecordFact>
      <RecordProperty label="LinkedIn page" htmlFor="linkedin">
        <input id="linkedin" />
      </RecordProperty>
    </RecordProperties>,
  );

  expect(screen.getByRole("textbox", { name: "Location" })).toBeDefined();
  expect(screen.getByText("Location").className).toContain("sr-only");
  expect(screen.getByRole("textbox", { name: "LinkedIn page" })).toBeDefined();
  expect(screen.getByText("LinkedIn page").closest(".sr-only")).toBeNull();
});

test("Details is a region named by its small label, with a link to the type's fields", async () => {
  renderWithRouter(
    <RecordProperties title="Details" fieldsPath="/fields/things">
      <RecordProperty label="LinkedIn page" htmlFor="linkedin">
        <input id="linkedin" />
      </RecordProperty>
    </RecordProperties>,
  );

  const section = await screen.findByRole("region", { name: "Details" });
  expect(within(section).getByRole("heading", { name: "Details" })).toBeDefined();
  expect(within(section).getByRole("textbox", { name: "LinkedIn page" })).toBeDefined();
  expect(within(section).getByRole("link", { name: copy.terms.field.title.many }).getAttribute("href")).toBe("/fields/things");
});

test("Details with no fields says so", () => {
  render(<RecordProperties title="Details">{[]}</RecordProperties>);

  expect(within(screen.getByRole("region", { name: "Details" })).getByText(copy.common.components.record.empty(copy.terms.field))).toBeDefined();
});

test("a panel section is a region named by its title, with its control beside it", () => {
  render(
    <RecordSection title="Organizations" control={<button type="button">Add</button>}>
      <RecordSectionEmpty>No organizations yet.</RecordSectionEmpty>
    </RecordSection>,
  );

  const section = screen.getByRole("region", { name: "Organizations" });
  expect(within(section).getByRole("button", { name: "Add" })).toBeDefined();
  expect(within(section).getByText("No organizations yet.")).toBeDefined();
});

test("the header's own action sits before the menu in the end column; the facts and notes keep the name's column", () => {
  render(
    <RecordLayout
      icon={Building2}
      name={<p>Name</p>}
      facts={<p>Fact</p>}
      action={<button type="button">New application</button>}
      menu={<button type="button">More actions</button>}
      notes={<p>Notes</p>}
    />,
  );

  const order = [...document.querySelectorAll("p, button")].map((part) => part.textContent);
  expect(order).toEqual(["Name", "New application", "More actions", "Fact", "Notes"]);
  const end = document.querySelector("[data-slot=record-end]");
  expect(screen.getByRole("button", { name: "New application" }).parentElement).toBe(end);
  expect(screen.getByRole("button", { name: "More actions" }).parentElement).toBe(end);
  const facts = document.querySelector("[data-slot=record-facts]") as HTMLElement;
  expect(facts.parentElement).toBe(document.querySelector("[data-slot=record-name]")?.parentElement);
});

test("a typed fact is marked so a dot parts it from the typed fact before; a choice is not", () => {
  render(
    <>
      <RecordFact label="Kind" htmlFor="kind">
        <button type="button" id="kind">
          Employer
        </button>
      </RecordFact>
      <RecordFact label="Location" htmlFor="location" typed>
        <input id="location" />
      </RecordFact>
    </>,
  );

  expect(screen.getByRole("button", { name: "Kind" }).closest("[data-slot=record-fact]")?.hasAttribute("data-typed")).toBe(false);
  expect(screen.getByRole("textbox", { name: "Location" }).closest("[data-slot=record-fact]")?.hasAttribute("data-typed")).toBe(true);
});

test("a wide property spans the full row and keeps its label beside, lined up with the others", () => {
  render(
    <RecordProperties title="Details">
      <RecordProperty label="Contact methods" htmlFor="methods" wide>
        <input id="methods" />
      </RecordProperty>
      <RecordProperty label="LinkedIn page" htmlFor="linkedin">
        <input id="linkedin" />
      </RecordProperty>
    </RecordProperties>,
  );

  const property = (label: string) => screen.getByText(label).closest("[data-slot=record-property]")?.className ?? "";
  expect(property("Contact methods")).toContain("[column-span:all]");
  expect(property("Contact methods")).toContain("grid-cols-[var(--spacing-property-label)_minmax(0,1fr)]");
  expect(property("LinkedIn page")).not.toContain("column-span");
});

test("on a phone the switches and a property's control fill their row; the header's action stays in the end column", () => {
  render(
    <>
      <RecordLayout icon={Building2} name={<p>Name</p>} action={<button type="button">Header action</button>} switches={<div role="radiogroup" aria-label="Type" />} />
      <RecordProperty label="Repeat">
        <div role="radiogroup" aria-label="Repeat" />
      </RecordProperty>
    </>,
  );

  expect(screen.getByRole("button", { name: "Header action" }).closest("[data-fill-row]")).toBeNull();
  expect(screen.getByRole("radiogroup", { name: "Type" }).closest("[data-fill-row]")?.getAttribute("data-slot")).toBe("record-switches");
  expect(screen.getByRole("radiogroup", { name: "Repeat" }).closest("[data-fill-row]")?.getAttribute("data-slot")).toBe("record-property");
});

test("a name taller than its rest height is marked cut, and not while it is being edited", async () => {
  const { container } = render(<RecordLayout icon={Building2} name={<textarea data-slot="line-input" aria-label="Title" defaultValue="A long title" />} />);
  const slot = container.querySelector("[data-slot=record-name]") as HTMLElement;
  const box = screen.getByRole("textbox", { name: "Title" });
  let tall = true;
  Object.defineProperty(box, "scrollHeight", { configurable: true, get: () => (tall ? 200 : 87) });
  Object.defineProperty(box, "clientHeight", { configurable: true, get: () => 87 });

  act(() => box.dispatchEvent(new Event("input", { bubbles: true })));
  expect(slot.hasAttribute("data-cut")).toBe(true);
  act(() => box.focus());
  await waitFor(() => expect(slot.hasAttribute("data-cut")).toBe(false));
  act(() => box.blur());
  await waitFor(() => expect(slot.hasAttribute("data-cut")).toBe(true));

  tall = false;
  act(() => box.dispatchEvent(new Event("input", { bubbles: true })));
  expect(slot.hasAttribute("data-cut")).toBe(false);
});

test("a name held on one line and wider than its box stays marked cut", () => {
  const { container } = render(<RecordLayout icon={Building2} name={<textarea data-slot="line-input" aria-label="Title" defaultValue="A long title" />} />);
  const slot = container.querySelector("[data-slot=record-name]") as HTMLElement;
  const box = screen.getByRole("textbox", { name: "Title" });
  Object.defineProperty(box, "scrollHeight", { configurable: true, get: () => 87 });
  Object.defineProperty(box, "clientHeight", { configurable: true, get: () => 87 });
  Object.defineProperty(box, "scrollWidth", { configurable: true, get: () => 400 });
  Object.defineProperty(box, "clientWidth", { configurable: true, get: () => 228 });

  act(() => box.dispatchEvent(new Event("input", { bubbles: true })));
  expect(slot.hasAttribute("data-cut")).toBe(true);
});
