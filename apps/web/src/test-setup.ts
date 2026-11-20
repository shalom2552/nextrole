import { cleanup } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach } from "vitest";

afterEach(cleanup);
afterEach(() => {
  toast.dismiss();
});

// Width queries (`useBelow`'s `(width < 48rem)`) are answered from `window.innerWidth`, which a test sets; the window
// can hover, as a desktop's; others never match.
function matchesWidth(query: string): boolean {
  if (query === "(any-hover: hover)") return true;
  const range = /^\(width (<|>=) ([\d.]+)rem\)$/.exec(query);
  if (!range) return false;
  const edge = Number(range[2]) * 16;
  return range[1] === "<" ? window.innerWidth < edge : window.innerWidth >= edge;
}

Object.defineProperty(window, "matchMedia", {
  configurable: true,
  writable: true,
  value: (query: string): MediaQueryList => ({
    get matches() {
      return matchesWidth(query);
    },
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
});

window.scrollTo = () => {};
// The router scrolls the page's panel to the top on navigation; jsdom has no element scrolling.
Element.prototype.scrollTo = () => {};

// Radix Select scrolls to and captures the pointer on its options; jsdom has neither.
Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};

// cmdk measures its list for the Command picker; jsdom has no ResizeObserver.
window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// jsdom has no layout, and a windowed list (`DataTable`) draws only the rows that fit its scroller.
const rowHeight = 40;
const offsetHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight");
Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
  configurable: true,
  get(this: HTMLElement) {
    return this.hasAttribute("data-index") ? rowHeight : (offsetHeight?.get?.call(this) ?? 0);
  },
});
const clientHeight = Object.getOwnPropertyDescriptor(Element.prototype, "clientHeight");
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
  configurable: true,
  get(this: HTMLElement) {
    return this.dataset.slot === "table-container" ? window.innerHeight : (clientHeight?.get?.call(this) ?? 0);
  },
});
