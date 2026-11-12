import { render, screen } from "@testing-library/react";
import { Building2 } from "lucide-react";
import { expect, test } from "vitest";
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
    <RecordProperties>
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
