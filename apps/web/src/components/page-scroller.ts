// From `md` the page scrolls inside the app shell's inset panel, below `md` the document scrolls. A config page's
// raised panel scrolls its own content at every width, inside the shell's. Each of these is marked; pieces that follow
// the page's scroll ask here which element scrolls it.
const attribute = "data-page-scroller";
const marked = `[${attribute}]`;
export const pageScrollerProps = { [attribute]: "" };
export const pageScrollerSelectors = [marked, `${marked} ${marked}`];

export function pageScroller(): { element: Element; top: number } {
  const scrollers = [...document.querySelectorAll(marked)].reverse();
  const panel = scrollers.find((element) => getComputedStyle(element).overflowY !== "visible");
  if (panel) return { element: panel, top: panel.getBoundingClientRect().top };
  return { element: document.scrollingElement ?? document.documentElement, top: 0 };
}
