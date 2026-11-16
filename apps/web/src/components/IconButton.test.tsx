import { act, render, screen } from "@testing-library/react";
import { TrashIcon } from "lucide-react";
import { afterEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { IconButton } from "./IconButton";

afterEach(() => {
  vi.restoreAllMocks();
});

function renderButton() {
  render(
    <TooltipProvider>
      <IconButton label="Delete" icon={TrashIcon} />
    </TooltipProvider>,
  );
  return screen.getByRole("button", { name: "Delete" });
}

test("its tip opens when keyboard focus reaches it", () => {
  const button = renderButton();

  act(() => button.focus());

  expect(screen.getByRole("tooltip")).toBeDefined();
});

test("its tip stays closed when the app moves focus to it after a tap, which the browser does not show", () => {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) {
    return selector === ":focus-visible" ? false : matches.call(this, selector);
  });
  const button = renderButton();

  act(() => button.focus());

  expect(screen.queryByRole("tooltip")).toBeNull();
});

test("its tip stays closed on focus where nothing can hover, as on a phone, even when that focus shows", () => {
  const matchMedia = window.matchMedia;
  vi.spyOn(window, "matchMedia").mockImplementation((query) => (query === "(any-hover: hover)" ? { ...matchMedia(query), matches: false } : matchMedia(query)));
  const button = renderButton();

  act(() => button.focus());

  expect(screen.queryByRole("tooltip")).toBeNull();
});
