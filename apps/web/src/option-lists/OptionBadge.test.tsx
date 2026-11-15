import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { BadgeLine } from "./OptionBadge";

afterEach(() => vi.restoreAllMocks());

test("the +N chip names the badges it hides to a screen reader", () => {
  // Room for one 50px badge and the chip: the other two fold into +2.
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 40, 10));
  const items = ["Employer", "Course", "Recruiter"].map((name) => ({ id: name, name, hex: undefined }));

  render(
    <TooltipProvider>
      <BadgeLine items={items} />
    </TooltipProvider>,
  );

  const more = screen.getAllByRole("listitem").at(-1) as HTMLElement;
  expect(more.textContent).toContain("Course, Recruiter");
  expect(screen.getByText("+2").closest("[aria-hidden]")).not.toBeNull();
});
