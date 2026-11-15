import { fireEvent, render, screen, within } from "@testing-library/react";
import { Building2, PlusIcon, TrashIcon } from "lucide-react";
import { expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { RecordFact, RecordLayout, RecordProperties, RecordProperty } from "./RecordLayout";

test("the parts sit in order: name, facts, notes, the record's cards, then related cards", () => {
  const { container } = render(
    <RecordLayout
      icon={Building2}
      name={<p>Name</p>}
      facts={<p>Fact</p>}
      notes={<p>Notes</p>}
      related={<p>Related</p>}
    >
      <p>Card</p>
    </RecordLayout>,
  );

  expect([...container.querySelectorAll("p")].map((part) => part.textContent)).toEqual(["Name", "Fact", "Notes", "Card", "Related"]);
});

test("with no facts or related cards, their areas are left out", () => {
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

test("the fields card is a region named by its small label", () => {
  render(
    <RecordProperties title="Details">
      <RecordProperty label="LinkedIn page" htmlFor="linkedin">
        <input id="linkedin" />
      </RecordProperty>
    </RecordProperties>,
  );

  const card = screen.getByRole("region", { name: "Details" });
  expect(within(card).getByRole("heading", { name: "Details" })).toBeDefined();
  expect(within(card).getByRole("textbox", { name: "LinkedIn page" })).toBeDefined();
});

test("the header's actions sit after the name, primary first and the more menu last, in the corner", async () => {
  const remove = vi.fn();
  render(
    <TooltipProvider>
      <RecordLayout
        icon={Building2}
        name={<p>Name</p>}
        actions={[
          { label: "Delete", icon: TrashIcon, variant: "destructive", inMenu: true, onClick: remove },
          { label: "New application", icon: PlusIcon, primary: true, onClick: () => {} },
        ]}
      />
    </TooltipProvider>,
  );

  const buttons = screen.getAllByRole("button");
  expect(buttons.map((button) => button.getAttribute("aria-label") ?? button.textContent)).toEqual(["New application", "More actions"]);
  fireEvent.pointerDown(screen.getByRole("button", { name: "More actions" }), { button: 0, ctrlKey: false });
  fireEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: "Delete" }));
  expect(remove).toHaveBeenCalledOnce();
});

test("a typed fact is marked so a dot parts it from the typed fact before; a choice is not", () => {
  render(
    <>
      <RecordFact label="Kind" htmlFor="kind">
        <button type="button" id="kind">Employer</button>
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

  const wide = screen.getByText("Contact methods").closest("label")?.parentElement?.className;
  expect(wide).toContain("col-span-full");
  expect(wide).not.toContain("grid-cols-1");
  expect(screen.getByText("LinkedIn page").closest("label")?.parentElement?.className).not.toContain("col-span-full");
});
