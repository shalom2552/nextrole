// From `md` the page scrolls inside the app shell's inset panel, below `md` the document scrolls. The panel is marked
// so the router can reset its scroll too.
const attribute = "data-page-scroller";
const marked = `[${attribute}]`;
export const pageScrollerProps = { [attribute]: "" };
export const pageScrollerSelectors = [marked];
