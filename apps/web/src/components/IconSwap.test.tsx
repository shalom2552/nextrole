import { fireEvent, render } from "@testing-library/react";
import { CheckIcon, CopyIcon, RefreshCwIcon } from "lucide-react";
import { afterEach, expect, test, vi } from "vitest";
import { useConfirmPulse } from "./confirm-pulse";
import { IconSwap } from "./IconSwap";

function stubRunningAnimation() {
  Object.defineProperty(HTMLElement.prototype, "getAnimations", {
    configurable: true,
    value: () => [{} as Animation],
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLElement.prototype, "getAnimations");
});

test("renders only the initial icon on mount without marking it as swapping in", () => {
  const { container } = render(<IconSwap state="copy" icon={CopyIcon} />);

  const slot = container.querySelector('[data-slot="icon-swap"]');
  expect(slot).not.toBeNull();
  expect(slot?.querySelectorAll("svg")).toHaveLength(1);
  expect(slot?.querySelector('[data-icon-swap="in"]')).toBeNull();
  expect(slot?.querySelector('[data-icon-swap="out"]')).toBeNull();
});

test("holds the outgoing icon while its exit animation runs and removes it when the animation ends", () => {
  stubRunningAnimation();
  const { container, rerender } = render(<IconSwap state="copy" icon={<CopyIcon data-testid="copy" />} />);

  rerender(<IconSwap state="done" icon={<CheckIcon data-testid="check" />} />);

  const out = container.querySelector<HTMLElement>('[data-icon-swap="out"]');
  const incoming = container.querySelector<HTMLElement>('[data-icon-swap="in"]');
  expect(out?.querySelector('[data-testid="copy"]')).not.toBeNull();
  expect(incoming?.querySelector('[data-testid="check"]')).not.toBeNull();

  fireEvent(out as HTMLElement, new Event("webkitAnimationEnd", { bubbles: true }));

  expect(container.querySelector('[data-icon-swap="out"]')).toBeNull();
  expect(container.querySelector('[data-testid="check"]')).not.toBeNull();
});

test("clears the outgoing icon right away when no animation runs, as under reduced motion", () => {
  const { container, rerender } = render(<IconSwap state="copy" icon={<CopyIcon data-testid="copy" />} />);

  rerender(<IconSwap state="done" icon={<CheckIcon data-testid="check" />} />);

  expect(container.querySelector('[data-icon-swap="out"]')).toBeNull();
  expect(container.querySelector('[data-testid="check"]')).not.toBeNull();
});

test("rapid swaps settle on the latest icon once animations finish", () => {
  stubRunningAnimation();
  const { container, rerender } = render(<IconSwap state="a" icon={<CopyIcon data-testid="a" />} />);

  rerender(<IconSwap state="b" icon={<CheckIcon data-testid="b" />} />);
  rerender(<IconSwap state="c" icon={<RefreshCwIcon data-testid="c" />} />);

  const out = container.querySelector<HTMLElement>('[data-icon-swap="out"]');
  expect(out?.querySelector('[data-testid="b"]')).not.toBeNull();
  expect(container.querySelector('[data-icon-swap="in"] [data-testid="c"]')).not.toBeNull();

  fireEvent(out as HTMLElement, new Event("webkitAnimationEnd", { bubbles: true }));

  expect(container.querySelector('[data-icon-swap="out"]')).toBeNull();
  expect(container.querySelector('[data-testid="c"]')).not.toBeNull();
});

test("re-rendering with a new inline icon element and unchanged state does not trigger a swap", () => {
  stubRunningAnimation();
  const { container, rerender } = render(<IconSwap state="same" icon={<CopyIcon data-testid="first" />} />);

  rerender(<IconSwap state="same" icon={<CopyIcon data-testid="second" />} />);

  expect(container.querySelector('[data-icon-swap="out"]')).toBeNull();
  expect(container.querySelector('[data-icon-swap="in"]')).toBeNull();
  expect(container.querySelector('[data-testid="second"]')).not.toBeNull();
});

function PulseHost({ active }: { active: boolean }) {
  const pulse = useConfirmPulse(active);
  return <div data-testid="host" {...pulse} />;
}

test("confirm pulse stays off on initial mount even when already active, and arms only on false to true", () => {
  const initial = render(<PulseHost active />);
  expect(initial.getByTestId("host").hasAttribute("data-confirm")).toBe(false);
  initial.unmount();

  const { getByTestId, rerender } = render(<PulseHost active={false} />);
  const host = getByTestId("host");
  expect(host.hasAttribute("data-confirm")).toBe(false);

  rerender(<PulseHost active />);
  expect(host.hasAttribute("data-confirm")).toBe(true);

  fireEvent(host, new Event("webkitAnimationEnd", { bubbles: true }));
  expect(host.hasAttribute("data-confirm")).toBe(false);

  rerender(<PulseHost active={false} />);
  rerender(<PulseHost active />);
  expect(host.hasAttribute("data-confirm")).toBe(true);

  rerender(<PulseHost active={false} />);
  expect(host.hasAttribute("data-confirm")).toBe(false);
});
