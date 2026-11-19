// From `md` the page scrolls inside the app shell's inset panel, below `md` the document scrolls. The panel is marked
// so the router can reset its scroll too.
const attribute = "data-page-scroller";
const marked = `[${attribute}]`;
export const pageScrollerProps = { [attribute]: "" };
// A config page's sections scroll in their own area beside a docked sheet (`Page.tsx`). The router finds one element per
// selector, so the area has its own.
const configAttribute = "data-config-scroller";
export const configScrollerProps = { [configAttribute]: "" };
// A record's main column and its panel scroll apart once the panel sits beside it (`Page.tsx`), one selector each.
const recordMainAttribute = "data-record-main-scroller";
export const recordMainScrollerProps = { [recordMainAttribute]: "" };
const recordPanelAttribute = "data-record-panel-scroller";
export const recordPanelScrollerProps = { [recordPanelAttribute]: "" };
// From `md` a list's table scrolls inside the page's frame (`DataTable`).
const listTable = '[data-slot="table-frame"] > [data-slot="table-container"]';
export const pageScrollerSelectors = [marked, `[${configAttribute}]`, `[${recordMainAttribute}]`, `[${recordPanelAttribute}]`, listTable];
