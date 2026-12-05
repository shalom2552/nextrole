import { cleanup, configure } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach } from "vitest";

configure({ asyncUtilTimeout: 5000 });

afterEach(cleanup);
afterEach(() => {
  toast.dismiss();
  localStorage.clear();
});
afterEach(() => {
  window.history.replaceState(null, "", "/");
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
});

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
Element.prototype.scrollTo = () => {};

Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};
Element.prototype.setPointerCapture = () => {};

for (const [token, value] of Object.entries({ "--spacing-dashboard-track": "14.5rem", "--spacing-stage-tile": "7rem", "--spacing-swatch-cell": "2rem", "--container-dashboard-panel": "54rem" })) {
  document.documentElement.style.setProperty(token, value);
}

window.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

Object.defineProperty(HTMLElement.prototype, "isContentEditable", {
  configurable: true,
  get(this: HTMLElement) {
    const host = this.closest("[contenteditable]");
    return host !== null && host.getAttribute("contenteditable") !== "false";
  },
});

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
    return this.dataset.slot === "table-container" || this.hasAttribute("data-page-scroller") || this.hasAttribute("data-menu-scroll") ? window.innerHeight : (clientHeight?.get?.call(this) ?? 0);
  },
});
