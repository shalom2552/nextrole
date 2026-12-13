import { copy } from "@nextrole/shared";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { Fold, FoldContent, FoldTrigger } from "./Fold";

const words = copy.common.components.fold;

afterEach(() => {
  vi.restoreAllMocks();
  document.head.querySelector("[data-fold-cap]")?.remove();
});

function renderFold(contentHeight: number) {
  const cap = document.createElement("style");
  cap.dataset.foldCap = "";
  cap.textContent = '[data-slot="fold-content"] { --fold-cap: 200px; }';
  document.head.append(cap);
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(contentHeight);
  const view = render(
    <Fold>
      <FoldContent>
        <textarea aria-label="Body" />
      </FoldContent>
      <FoldTrigger />
    </Fold>,
  );
  return { view, content: view.container.querySelector<HTMLElement>('[data-slot="fold-content"]') };
}

test("content within the cap shows whole, with no fold control", () => {
  const { content } = renderFold(200);
  expect(screen.queryByRole("button")).toBeNull();
  expect(content?.hasAttribute("data-more")).toBe(false);
});

test("content past the cap folds, and Show More and Show Less open and close it", () => {
  const { content } = renderFold(600);
  const toggle = screen.getByRole("button", { name: words.more });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(content?.dataset.more).toBe("end");

  fireEvent.click(toggle);
  expect(toggle.textContent).toBe(words.less);
  expect(toggle.getAttribute("aria-expanded")).toBe("true");
  expect(toggle.getAttribute("aria-controls")).toBe(content?.id);
  expect(content?.hasAttribute("data-open")).toBe(true);
  expect(content?.hasAttribute("data-more")).toBe(false);

  const scroll = vi.spyOn(Element.prototype, "scrollIntoView");
  fireEvent.click(toggle);
  expect(toggle.textContent).toBe(words.more);
  expect(content?.hasAttribute("data-open")).toBe(false);
  expect(scroll).toHaveBeenCalledWith({ block: "nearest" });
});

test("focus moving into folded content opens it", () => {
  const { content } = renderFold(600);
  act(() => screen.getByRole("textbox", { name: "Body" }).focus());
  expect(content?.hasAttribute("data-open")).toBe(true);
  expect(screen.getByRole("button", { name: words.less }).getAttribute("aria-expanded")).toBe("true");
});

test("focus on the fold control leaves the content folded", () => {
  const { content } = renderFold(600);
  act(() => screen.getByRole("button", { name: words.more }).focus());
  expect(content?.hasAttribute("data-open")).toBe(false);
});

test("content outside a Fold shows whole, with no box of its own", () => {
  const { container } = render(
    <FoldContent>
      <p>Body</p>
    </FoldContent>,
  );
  expect(container.innerHTML).toBe("<p>Body</p>");
});
