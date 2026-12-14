import { renderHook } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import { useHeldSheetHeight } from "./held-height";

afterEach(() => {
  Reflect.deleteProperty(Element.prototype, "animate");
  document.documentElement.removeAttribute("style");
  document.body.replaceChildren();
});

test.each([".28s", "280ms"])("a sheet's height change runs for the surface duration written as %s", (written) => {
  document.documentElement.style.setProperty("--duration-surface", written);
  const durations: unknown[] = [];
  Element.prototype.animate = ((_frames: Keyframe[], options?: KeyframeAnimationOptions) => {
    durations.push(options?.duration);
    return { cancel() {}, pause() {}, addEventListener() {}, onfinish: null } as unknown as Animation;
  }) as typeof Element.prototype.animate;
  const sheet = document.createElement("div");
  document.body.append(sheet);
  let height = 100;
  sheet.getBoundingClientRect = () => ({ height }) as DOMRect;
  const { result } = renderHook(() => useHeldSheetHeight(sheet));

  result.current(() => {
    height = 200;
  });

  expect(durations).toEqual([280]);
});
