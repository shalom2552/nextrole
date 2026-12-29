import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { PickerTrigger } from "./picker/PickerTrigger";

test("a dropdown box shows its text on hover only while the text is cut", () => {
  render(<PickerTrigger text="About an Application" placeholder="" />);
  const text = screen.getByText("About an Application");
  text.style.overflowX = "hidden";

  fireEvent.pointerEnter(text);
  expect(text.title).toBe("");

  Object.defineProperty(text, "scrollWidth", { configurable: true, value: 240 });
  fireEvent.pointerEnter(text);
  expect(text.title).toBe("About an Application");

  Object.defineProperty(text, "scrollWidth", { configurable: true, value: 0 });
  fireEvent.pointerEnter(text);
  expect(text.title).toBe("");
});
