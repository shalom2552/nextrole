import { cleanup } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach } from "vitest";

afterEach(cleanup);
afterEach(() => {
  toast.dismiss();
});

Object.defineProperty(window, "matchMedia", {
  value: (query: string): MediaQueryList => ({
    matches: false,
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
