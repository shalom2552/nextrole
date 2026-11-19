// From `md` the page scrolls inside the app shell's inset panel, below `md` the document scrolls. The panel is marked
// so the router can reset its scroll too.
const attribute = "data-page-scroller";
const marked = `[${attribute}]`;
export const pageScrollerProps = { [attribute]: "" };
// A config page's sections scroll in their own area beside a docked sheet (`Page.tsx`). The router finds one element per
// selector, so the area has its own.
const configAttribute = "data-config-scroller";
export const configScrollerProps = { [configAttribute]: "" };
// From `md` a list's table scrolls inside the page's frame (`DataTable`).
const listTable = '[data-slot="table-frame"] > [data-slot="table-container"]';
export const pageScrollerSelectors = [marked, `[${configAttribute}]`, listTable];
