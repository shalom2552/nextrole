// From `md` the page scrolls inside the app shell's inset panel, below `md` the document scrolls (decisions D46). The
// shell marks the panel; pieces that follow the page's scroll ask here which element scrolls it.
const attribute = "data-page-scroller";
export const pageScrollerProps = { [attribute]: "" };
export const pageScrollerSelector = `[${attribute}]`;

// The element that scrolls the page, and the viewport offset of its visible top.
export function pageScroller(): { element: Element; top: number } {
  const panel = document.querySelector(pageScrollerSelector);
  if (panel && getComputedStyle(panel).overflowY !== "visible") return { element: panel, top: panel.getBoundingClientRect().top };
  return { element: document.scrollingElement ?? document.documentElement, top: 0 };
}
