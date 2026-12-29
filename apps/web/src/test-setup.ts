import { readFileSync } from "node:fs";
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
Range.prototype.getClientRects = () => document.createElement("div").getClientRects();
Range.prototype.getBoundingClientRect = () => new DOMRect();
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};
Element.prototype.setPointerCapture = () => {};

const appCss = readFileSync(`${import.meta.dirname}/index.css`, "utf8");

function tokenIn(name: string): string {
  const value = new RegExp(`${name}:\\s*([^;]+);`).exec(appCss)?.[1] ?? "";
  const alias = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  return alias ? tokenIn(alias) : value;
}

for (const token of ["--spacing-dashboard-track", "--spacing-stage-tile", "--spacing-swatch-cell", "--container-dashboard-panel", "--container-record-action"]) {
  document.documentElement.style.setProperty(token, tokenIn(token));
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
