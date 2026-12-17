import { act, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, test } from "vitest";
import { fakeResizes, sized } from "./fake-resizes";
import { FoldButton } from "./FoldButton";
import { FoldWell } from "./FoldWell";
import { DialogViewBody, ResponsiveDialog } from "./ResponsiveDialog";

const desktopWidth = window.innerWidth;
let resizes: ReturnType<typeof fakeResizes> | undefined;

afterEach(() => {
  Reflect.deleteProperty(HTMLElement.prototype, "getAnimations");
  resizes?.restore();
  resizes = undefined;
  window.innerWidth = desktopWidth;
});

function Folding() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <FoldButton open={open} controls="well" onClick={() => setOpen((was) => !was)}>
        More
      </FoldButton>
      <FoldWell open={open} id="well" label="Details">
        <input aria-label="Detail" />
      </FoldWell>
    </>
  );
}

function animateExits() {
  HTMLElement.prototype.getAnimations = () => [{} as Animation];
}

function finishClosing(well: HTMLElement) {
  act(() => {
    well.dispatchEvent(new Event("webkitAnimationEnd", { bubbles: true }));
  });
}

function press() {
  const trigger = screen.getByRole("button", { name: "More" });
  act(() => trigger.focus());
  fireEvent.click(trigger);
  return trigger;
}

test("opening and closing a fold leaves focus on its trigger, and nothing inside can be reached while it closes", () => {
  animateExits();
  render(<Folding />);

  const trigger = press();
  const well = screen.getByRole("group", { name: "Details" });
  expect(document.activeElement).toBe(trigger);
  expect(well.hasAttribute("inert")).toBe(false);

  press();
  expect(document.activeElement).toBe(trigger);
  expect(well.hasAttribute("inert")).toBe(true);
  expect(well.isConnected).toBe(true);

  finishClosing(well);
  expect(well.isConnected).toBe(false);
});

test("on a phone an open fold lets its sheet shrink again, and the sheet holds its height once the fold has closed", () => {
  window.innerWidth = 500;
  resizes = fakeResizes();
  animateExits();
  render(
    <ResponsiveDialog open onOpenChange={() => {}} title="New thing">
      <DialogViewBody>
        <Folding />
      </DialogViewBody>
    </ResponsiveDialog>,
  );
  const sheet = screen.getByRole("dialog", { name: "New thing" });
  const held = () => sheet.style.getPropertyValue("--held-height");
  let height = 300;
  sized(sheet, () => height);
  resizes.resized();
  expect(held()).toBe("300px");

  press();
  height = 500;
  resizes.resized();
  expect(held()).toBe("");

  press();
  expect(held()).toBe("");
  height = 320;
  finishClosing(screen.getByRole("group", { name: "Details", hidden: true }));
  expect(held()).toBe("320px");
});
