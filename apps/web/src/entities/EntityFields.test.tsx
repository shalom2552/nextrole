import { organizationType as organizations } from "@jobtracker/shared";
import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { EntityFields } from "./EntityFields";

test("a record field input has a scoped name and its label", () => {
  const fields = organizations.fields.filter((field) => field.key === "name");
  render(<EntityFields type={organizations} fields={fields} values={{}} errors={{}} onChange={() => {}} />);
  expect(screen.getByRole("textbox", { name: "Name" }).getAttribute("name")).toBe("organizations-name");
});
