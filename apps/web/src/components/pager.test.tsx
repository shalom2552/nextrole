import { act, createEvent, fireEvent, render } from "@testing-library/react";
import { Suspense, useLayoutEffect, useRef } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { type Pager, usePager } from "./pager";
import type { Step } from "./swipe";

interface HostProps {
  at: number;
  onPager?: (pager: Pager<number>) => void;
  onSettled?: (settled: number | null) => void;
  goStep: (step: Step) => unknown;
  toFar?: () => unknown;
  toHere?: () => void;
  can?: (step: Step) => boolean;
  slow?: Slow;
  heavy?: (pager: Pager<number>) => boolean;
}

interface Slow {
  done: boolean;
  wait: Promise<void>;
  open: () => void;
}

function slowGate(): Slow {
  const gate = { done: false, wait: Promise.resolve(), open: () => {} };
  gate.wait = new Promise<void>((resolve) => {
    gate.open = () => {
      gate.done = true;
      resolve();
    };
  });
  return gate;
}

function Heavy({ slow, drawn }: { slow: Slow; drawn: boolean }) {
  if (drawn && !slow.done) throw slow.wait;
  return null;
}

const width = 400;

function Host({ at, goStep, toFar = () => {}, toHere = () => {}, can, onPager, onSettled, slow, heavy = () => false }: HostProps) {
  const surface = useRef<HTMLDivElement>(null);
  const pager = usePager(surface, at, goStep, { can });
  onPager?.(pager);
  useLayoutEffect(() => {
    onSettled?.(pager.settled);
  });
  return (
    <>
      <div ref={surface} data-testid="surface">
        <div
          data-pager=""
          ref={(track) => {
            if (track) Object.defineProperty(track, "offsetWidth", { value: width, configurable: true });
          }}
        >
          <span data-testid="inside">{at}</span>
          <input aria-label="Text" />
          <div role="radiogroup" aria-label="Choices" aria-orientation="horizontal" />
          <div
            data-testid="strip"
            style={{ overflowX: "auto", overflowY: "hidden" }}
            ref={(strip) => {
              if (strip) Object.defineProperties(strip, { scrollWidth: { value: 500, configurable: true }, clientWidth: { value: 300, configurable: true } });
            }}
          />
          <div data-testid="row" style={{ touchAction: "pan-y" }} />
        </div>
      </div>
      <p data-testid="beside">{pager.beside ? `${pager.beside.step} ${pager.beside.at}` : ""}</p>
      <p data-testid="heading">{pager.heading ?? ""}</p>
      <p data-testid="aim">{pager.aim ?? ""}</p>
      {slow && (
        <Suspense fallback={null}>
          <Heavy slow={slow} drawn={heavy(pager)} />
        </Suspense>
      )}
      <button type="button" onClick={() => pager.step(1)}>
        Next
      </button>
      <button type="button" onClick={() => pager.step(-1)}>
        Previous
      </button>
      <button type="button" onClick={() => pager.to(3, toFar)}>
        Far
      </button>
      <button type="button" onClick={() => pager.to(at, toHere)}>
        Here
      </button>
      <button type="button" onClick={() => pager.stay()}>
        Stay
      </button>
    </>
  );
}

const touch = { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0 };

type PointerKind = "pointerDown" | "pointerMove" | "pointerUp";

function pointer(kind: PointerKind, target: Element | Window, clientX: number, time = 0, clientY = 300, pointerType = "touch") {
  const event = createEvent[kind](target, { ...touch, pointerType, clientX, clientY });
  Object.defineProperty(event, "timeStamp", { value: time });
  fireEvent(target, event);
}

function swipe(surface: Element, moves: readonly (readonly [number, number])[], pointerType = "touch") {
  const [first, ...rest] = moves;
  if (!first) return;
  pointer("pointerDown", surface, first[0], first[1], 300, pointerType);
  for (const [x, time] of rest.slice(0, -1)) pointer("pointerMove", window, x, time, 300, pointerType);
  const last = rest.at(-1);
  if (last) pointer("pointerUp", window, last[0], last[1], 300, pointerType);
}

const slow: readonly (readonly [number, number])[] = [
  [300, 0],
  [100, 1000],
  [90, 1100],
];

interface Run {
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  cancel: ReturnType<typeof vi.fn>;
  onfinish: (() => void) | null;
}

function withMotion() {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame"] });
  document.documentElement.style.setProperty("--duration-quick", "120ms");
  document.documentElement.style.setProperty("--duration-page", "280ms");
  const runs: Run[] = [];
  Element.prototype.animate = ((frames: Keyframe[] | PropertyIndexedKeyframes | null, options?: number | KeyframeAnimationOptions) => {
    const run: Run = { frames: frames as Keyframe[], options: options as KeyframeAnimationOptions, cancel: vi.fn(), onfinish: null };
    runs.push(run);
    return run as unknown as Animation;
  }) as typeof Element.prototype.animate;
  return runs;
}

const end = (run: Run | undefined) => run?.frames.at(-1)?.translate;
const finish = (run: Run | undefined) => act(() => run?.onfinish?.());
const trackOf = (shown: ReturnType<typeof render>) => shown.container.querySelector<HTMLElement>("[data-pager]") as HTMLElement;

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(Element.prototype, "animate");
  document.documentElement.removeAttribute("style");
  delete document.documentElement.dataset.motion;
});

test("the page and its neighbors follow a sideways finger one to one, with no fade", () => {
  withMotion();
  const shown = render(<Host at={1} goStep={vi.fn()} />);

  pointer("pointerDown", shown.getByTestId("surface"), 300);
  pointer("pointerMove", window, 180, 10);
  vi.advanceTimersToNextFrame();
  expect(trackOf(shown).style.translate).toBe("-120px");
  expect(trackOf(shown).style.opacity).toBe("");
});

test("let go past half the width, the page slides the rest of the way and only then goes", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);

  swipe(shown.getByTestId("surface"), slow);
  expect(runs.at(-1)?.frames).toEqual([{ translate: "-210px" }, { translate: "-400px" }]);
  expect(goStep).not.toHaveBeenCalled();
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1]]);

  swipe(shown.getByTestId("surface"), [
    [100, 2000],
    [310, 3000],
    [320, 3100],
  ]);
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1], [-1]]);
});

test("let go short of half the width, the page springs back; a flick turns it however short", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);
  const surface = shown.getByTestId("surface");

  swipe(surface, [
    [300, 0],
    [200, 1000],
    [190, 1100],
  ]);
  expect(end(runs.at(-1))).toBe("0px");
  finish(runs.at(-1));
  expect(goStep).not.toHaveBeenCalled();

  swipe(surface, [
    [300, 2000],
    [280, 2020],
    [260, 2040],
  ]);
  expect(end(runs.at(-1))).toBe("-400px");
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1]]);
});

test("a flick back against a long drag springs back, and a finger that rests before it lifts flicks nothing", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);

  swipe(shown.getByTestId("surface"), [
    [300, 0],
    [60, 1000],
    [80, 1030],
    [100, 1060],
    [100, 1070],
  ]);
  expect(end(runs.at(-1))).toBe("0px");
  finish(runs.at(-1));
  expect(goStep).not.toHaveBeenCalled();

  swipe(shown.getByTestId("surface"), [
    [300, 2000],
    [280, 2020],
    [260, 2040],
    [260, 2300],
  ]);
  expect(end(runs.at(-1))).toBe("0px");
});

test("the rest of the slide takes longer the slower the finger, within bounds", () => {
  const runs = withMotion();
  const shown = render(<Host at={1} goStep={vi.fn()} />);
  const surface = shown.getByTestId("surface");

  swipe(surface, slow);
  expect(runs.at(-1)?.options.duration).toBe(280);

  swipe(surface, [
    [300, 2000],
    [260, 2010],
    [220, 2020],
  ]);
  expect(runs.at(-1)?.options.duration).toBe(120);

  swipe(surface, [
    [300, 4000],
    [200, 4100],
    [100, 4200],
    [100, 4210],
  ]);
  expect(runs.at(-1)?.options.duration).toBe(200);
});

test("with no page that way the drag holds back and springs back, and a swipe the other way goes", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={0} goStep={goStep} can={(step) => step === 1} />);
  const surface = shown.getByTestId("surface");

  pointer("pointerDown", surface, 100);
  pointer("pointerMove", window, 300, 10);
  vi.advanceTimersToNextFrame();
  expect(trackOf(shown).style.translate).toBe("50px");
  pointer("pointerUp", window, 300, 20);
  expect(end(runs.at(-1))).toBe("0px");

  swipe(surface, slow);
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1]]);
});

test("with no page either way a drag is left alone", () => {
  withMotion();
  const shown = render(<Host at={0} goStep={vi.fn()} can={() => false} />);

  pointer("pointerDown", shown.getByTestId("surface"), 300);
  pointer("pointerMove", window, 200, 10);
  vi.advanceTimersToNextFrame();
  expect(trackOf(shown).style.translate).toBe("");
});

test("a far page is drawn beside and slid to once; the shown page goes at once", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const toFar = vi.fn();
  const toHere = vi.fn();
  const shown = render(<Host at={0} goStep={goStep} toFar={toFar} toHere={toHere} />);

  fireEvent.click(shown.getByRole("button", { name: "Far" }));
  expect(shown.getByTestId("beside").textContent).toBe("1 3");
  expect(runs).toHaveLength(1);
  expect(end(runs[0])).toBe("-400px");
  expect(toFar).not.toHaveBeenCalled();
  finish(runs[0]);
  expect(toFar).toHaveBeenCalledTimes(1);
  expect(goStep).not.toHaveBeenCalled();

  shown.rerender(<Host at={3} goStep={goStep} toFar={toFar} toHere={toHere} />);
  fireEvent.click(shown.getByRole("button", { name: "Here" }));
  expect(toHere).toHaveBeenCalledTimes(1);
  expect(runs).toHaveLength(1);
});

test("a change that does not happen brings the page back and lets the far page go", () => {
  const runs = withMotion();
  const shown = render(<Host at={0} goStep={vi.fn()} />);

  fireEvent.click(shown.getByRole("button", { name: "Far" }));
  finish(runs.at(-1));
  fireEvent.click(shown.getByRole("button", { name: "Stay" }));
  expect(end(runs.at(-1))).toBe("0px");
  expect(shown.getByTestId("beside").textContent).toBe("1 3");
  finish(runs.at(-1));
  expect(shown.getByTestId("beside").textContent).toBe("");
});

test("leaving the page while it slides never goes", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);

  swipe(shown.getByTestId("surface"), slow);
  shown.unmount();
  expect(runs.at(-1)?.cancel).toHaveBeenCalled();
});

test("a finger lifted after the page is gone never goes", () => {
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);

  pointer("pointerDown", shown.getByTestId("surface"), 300);
  shown.unmount();
  pointer("pointerUp", window, 150, 10);
  expect(goStep).not.toHaveBeenCalled();
});

test("a new page shown puts the track back at rest", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={0} goStep={goStep} />);

  fireEvent.click(shown.getByRole("button", { name: "Far" }));
  finish(runs.at(-1));
  shown.rerender(<Host at={3} goStep={goStep} />);
  expect(runs.at(-1)?.cancel).toHaveBeenCalled();
  expect(trackOf(shown).style.translate).toBe("");
  expect(shown.getByTestId("beside").textContent).toBe("");
});

test("a finger that catches a sliding page lands the page it was going to and carries on from there", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);
  const surface = shown.getByTestId("surface");

  swipe(surface, slow);
  const sliding = runs.at(-1);
  vi.spyOn(window, "getComputedStyle").mockImplementation(() => ({ translate: "-300px" }) as CSSStyleDeclaration);
  pointer("pointerDown", surface, 200, 2000);
  pointer("pointerMove", window, 190, 2010);
  vi.restoreAllMocks();
  expect(sliding?.cancel).toHaveBeenCalled();
  expect(goStep.mock.calls).toEqual([[1]]);

  shown.rerender(<Host at={2} goStep={goStep} />);
  expect(trackOf(shown).style.translate).toBe("90px");
  pointer("pointerUp", window, 195, 3000);
  expect(end(runs.at(-1))).toBe("0px");
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1]]);
});

test("with motion off a swipe goes at once, and a mouse drag does nothing", () => {
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);
  const surface = shown.getByTestId("surface");

  swipe(surface, slow);
  swipe(surface, slow, "mouse");
  expect(goStep.mock.calls).toEqual([[1]]);

  const runs = withMotion();
  document.documentElement.dataset.motion = "reduce";
  swipe(surface, [
    [100, 2000],
    [310, 3000],
    [320, 3100],
  ]);
  expect(goStep.mock.calls).toEqual([[1], [-1]]);
  fireEvent.click(shown.getByRole("button", { name: "Far" }));
  expect(runs).toEqual([]);
});

test("a tap outside right after a swipe is not swallowed", () => {
  const shown = render(<Host at={1} goStep={vi.fn()} />);
  swipe(shown.getByTestId("surface"), slow);
  const far = shown.getByRole("button", { name: "Far" });
  fireEvent.pointerDown(far, { ...touch, pointerId: 2 });
  expect(fireEvent.touchEnd(far)).toBe(true);
});

test("a press inside that takes the pointer never turns into a swipe", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);

  pointer("pointerDown", shown.getByTestId("inside"), 300);
  fireEvent.gotPointerCapture(trackOf(shown), { pointerId: 1, bubbles: true });
  pointer("pointerMove", window, 200, 10);
  vi.advanceTimersToNextFrame();
  pointer("pointerUp", window, 50, 20);
  expect(goStep).not.toHaveBeenCalled();
  expect(trackOf(shown).style.translate).toBe("");
});

test("a drag that starts on something that moves or scrolls sideways itself never moves the page", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);

  shown.getByRole("textbox").focus();
  for (const start of [shown.getByRole("textbox"), shown.getByRole("radiogroup"), shown.getByTestId("strip"), shown.getByTestId("row")]) {
    pointer("pointerDown", start, 300);
    pointer("pointerMove", window, 200, 10);
    vi.advanceTimersToNextFrame();
    expect(trackOf(shown).style.translate).toBe("");
    pointer("pointerUp", window, 50, 20);
  }
  expect(goStep).not.toHaveBeenCalled();
});

test("a drag that starts upright stays a scroll, however sideways it turns later", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);

  pointer("pointerDown", shown.getByTestId("surface"), 300);
  pointer("pointerMove", window, 298, 10, 320);
  pointer("pointerMove", window, 50, 20, 325);
  vi.advanceTimersToNextFrame();
  expect(trackOf(shown).style.translate).toBe("");
  pointer("pointerUp", window, 40, 30, 325);
  expect(goStep).not.toHaveBeenCalled();
});

test("a touch whose moves something inside cancels is left to it", () => {
  withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);
  const inside = shown.getByTestId("inside");
  inside.addEventListener("touchmove", (event) => event.preventDefault());

  pointer("pointerDown", inside, 300);
  pointer("pointerMove", window, 200, 10);
  fireEvent.touchMove(inside);
  vi.advanceTimersToNextFrame();
  pointer("pointerUp", window, 50, 20);
  expect(goStep).not.toHaveBeenCalled();
});

test.each([
  ["a little diagonal", -7, -4],
  ["a little down first", -4, 10],
])("a thumb swipe that starts %s still turns the page", (_, startX, startY) => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);

  pointer("pointerDown", shown.getByTestId("surface"), 300);
  pointer("pointerMove", window, 300 + startX, 10, 300 + startY);
  pointer("pointerMove", window, 80, 1000, 303 + startY);
  pointer("pointerUp", window, 70, 1100, 303 + startY);
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1]]);
});

test("a scroll that drifts sideways a little never moves the page", () => {
  withMotion();
  const shown = render(<Host at={1} goStep={vi.fn()} />);

  pointer("pointerDown", shown.getByTestId("surface"), 200);
  for (const step of [1, 2, 3, 4]) {
    pointer("pointerMove", window, 200 + 4 * step, step * 10, 300 - 10 * step);
    vi.advanceTimersToNextFrame();
    expect(trackOf(shown).style.translate).toBe("");
  }
});

test("Next and Previous slide the page full width, then go; with motion off they go at once", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);

  fireEvent.click(shown.getByRole("button", { name: "Next" }));
  expect(runs.at(-1)?.frames).toEqual([{ translate: "0px" }, { translate: "-400px" }]);
  expect(shown.getByTestId("heading").textContent).toBe("1");
  expect(goStep).not.toHaveBeenCalled();
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1]]);

  shown.rerender(<Host at={2} goStep={goStep} />);
  expect(shown.getByTestId("heading").textContent).toBe("");
  fireEvent.click(shown.getByRole("button", { name: "Previous" }));
  expect(end(runs.at(-1))).toBe("400px");
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1], [-1]]);

  shown.rerender(<Host at={1} goStep={goStep} />);
  document.documentElement.dataset.motion = "reduce";
  const before = runs.length;
  fireEvent.click(shown.getByRole("button", { name: "Next" }));
  expect(goStep.mock.calls).toEqual([[1], [-1], [1]]);
  expect(runs).toHaveLength(before);
});

test("a second Next during a slide goes after the first lands, and Previous during it brings the page back", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);
  const next = shown.getByRole("button", { name: "Next" });

  fireEvent.click(next);
  fireEvent.click(next);
  expect(runs).toHaveLength(1);
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1]]);
  shown.rerender(<Host at={2} goStep={goStep} />);
  expect(runs).toHaveLength(2);
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1], [1]]);

  shown.rerender(<Host at={3} goStep={goStep} />);
  fireEvent.click(next);
  fireEvent.click(shown.getByRole("button", { name: "Previous" }));
  expect(end(runs.at(-1))).toBe("0px");
  expect(shown.getByTestId("heading").textContent).toBe("");
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1], [1]]);
});

test("the shown page pressed during a slide brings it back and goes at once; a far page turns it its own way", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const toHere = vi.fn();
  const toFar = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} toHere={toHere} toFar={toFar} />);

  swipe(shown.getByTestId("surface"), slow);
  fireEvent.click(shown.getByRole("button", { name: "Here" }));
  expect(toHere).toHaveBeenCalledTimes(1);
  expect(end(runs.at(-1))).toBe("0px");
  finish(runs.at(-1));
  expect(goStep).not.toHaveBeenCalled();

  fireEvent.click(shown.getByRole("button", { name: "Previous" }));
  fireEvent.click(shown.getByRole("button", { name: "Far" }));
  expect(shown.getByTestId("beside").textContent).toBe("1 3");
  expect(end(runs.at(-1))).toBe("-400px");
  finish(runs.at(-1));
  expect(toFar).toHaveBeenCalledTimes(1);
  expect(goStep).not.toHaveBeenCalled();
});

test("the heading turns at release, toward the page the slide goes to, and not on a spring back", () => {
  const runs = withMotion();
  const shown = render(<Host at={1} goStep={vi.fn()} />);
  const surface = shown.getByTestId("surface");

  swipe(surface, [
    [300, 0],
    [200, 1000],
    [190, 1100],
  ]);
  expect(shown.getByTestId("heading").textContent).toBe("");
  finish(runs.at(-1));

  swipe(surface, slow);
  expect(shown.getByTestId("heading").textContent).toBe("1");
});

test("a finger that lands between a slide's end and the new page keeps its place on the new page", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);
  const surface = shown.getByTestId("surface");

  swipe(surface, slow);
  finish(runs.at(-1));
  vi.spyOn(window, "getComputedStyle").mockImplementation(() => ({ translate: "-400px" }) as CSSStyleDeclaration);
  pointer("pointerDown", surface, 300, 2000);
  pointer("pointerMove", window, 320, 2010);
  vi.restoreAllMocks();
  shown.rerender(<Host at={2} goStep={goStep} />);
  expect(trackOf(shown).style.translate).toBe("20px");
  expect(surface.hasAttribute("data-paging")).toBe(true);
  pointer("pointerUp", window, 320, 3000);
  finish(runs.at(-1));
  expect(surface.hasAttribute("data-paging")).toBe(false);
});

test("the settled page trails the shown one, so neighbors can be drawn after it", () => {
  const seen: (number | null)[] = [];
  const shown = render(<Host at={1} goStep={vi.fn()} onPager={(pager) => seen.push(pager.settled)} />);
  expect(seen[0]).toBeNull();
  expect(seen.at(-1)).toBe(1);

  seen.length = 0;
  shown.rerender(<Host at={2} goStep={vi.fn()} onPager={(pager) => seen.push(pager.settled)} />);
  expect(seen[0]).toBe(1);
  expect(seen.at(-1)).toBe(2);
});

test("three Next taps inside one slide go three pages, one per tap", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);
  const next = shown.getByRole("button", { name: "Next" });

  fireEvent.click(next);
  fireEvent.click(next);
  fireEvent.click(next);
  for (const at of [2, 3, 4]) {
    finish(runs.at(-1));
    shown.rerender(<Host at={at} goStep={goStep} />);
  }
  expect(goStep.mock.calls).toEqual([[1], [1], [1]]);
  expect(runs).toHaveLength(3);
});

test("a change that is dropped after it was sent brings the page back to rest, and the next tap goes", async () => {
  const runs = withMotion();
  const goStep = vi.fn(() => Promise.resolve());
  const shown = render(<Host at={1} goStep={goStep} />);
  const next = shown.getByRole("button", { name: "Next" });

  fireEvent.click(next);
  finish(runs.at(-1));
  await act(async () => {});
  expect(runs.at(-1)?.frames.at(-1)?.translate).toBe("0px");
  finish(runs.at(-1));
  expect(shown.getByTestId("surface").hasAttribute("data-paging")).toBe(false);

  fireEvent.click(next);
  expect(end(runs.at(-1))).toBe("-400px");
  finish(runs.at(-1));
  expect(goStep.mock.calls).toEqual([[1], [1]]);
});

test("the surface is marked paging from the start of a slide until the new page shows or the page springs back", () => {
  const runs = withMotion();
  const goStep = vi.fn();
  const shown = render(<Host at={1} goStep={goStep} />);
  const surface = shown.getByTestId("surface");

  fireEvent.click(shown.getByRole("button", { name: "Next" }));
  expect(surface.hasAttribute("data-paging")).toBe(true);
  finish(runs.at(-1));
  expect(surface.hasAttribute("data-paging")).toBe(true);
  shown.rerender(<Host at={2} goStep={goStep} />);
  expect(surface.hasAttribute("data-paging")).toBe(false);

  swipe(surface, [
    [300, 2000],
    [200, 3000],
    [190, 3100],
  ]);
  expect(surface.hasAttribute("data-paging")).toBe(true);
  finish(runs.at(-1));
  expect(surface.hasAttribute("data-paging")).toBe(false);
});

test("a far page tapped is aimed at at once, and slid to only once it is drawn", async () => {
  const runs = withMotion();
  const slow = slowGate();
  const toFar = vi.fn();
  const shown = render(<Host at={0} goStep={vi.fn()} toFar={toFar} slow={slow} heavy={(pager) => pager.beside !== null} />);

  fireEvent.click(shown.getByRole("button", { name: "Far" }));
  expect(shown.getByTestId("aim").textContent).toBe("3");
  expect(runs).toHaveLength(0);

  await act(async () => slow.open());
  expect(end(runs.at(-1))).toBe("-400px");
  finish(runs.at(-1));
  expect(toFar).toHaveBeenCalledTimes(1);
});

test("a touch down draws the neighbors at once when their deferred drawing has not landed yet", () => {
  const settled: (number | null)[] = [];
  const slow = slowGate();
  const heavy = (pager: Pager<number>) => pager.settled === 2;
  const shown = render(<Host at={1} goStep={vi.fn()} slow={slow} heavy={heavy} onSettled={(value) => settled.push(value)} />);
  shown.rerender(<Host at={2} goStep={vi.fn()} slow={slow} heavy={heavy} onSettled={(value) => settled.push(value)} />);
  expect(settled.at(-1)).toBe(1);

  pointer("pointerDown", shown.getByTestId("surface"), 300);
  expect(settled.at(-1)).toBe(2);
});
