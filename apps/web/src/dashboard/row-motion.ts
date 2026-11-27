import { motionIsReduced } from "../settings/motion";

export interface ListRow<Item> {
  key: string;
  item: Item;
  leaving: boolean;
}

export interface RowMoves {
  entering: readonly string[];
  leaving: readonly string[];
}

export const noMoves: RowMoves = { entering: [], leaving: [] };

export function nextRows<Item>(previous: readonly ListRow<Item>[], shown: readonly Item[], keyOf: (item: Item) => string): { rows: ListRow<Item>[]; moves: RowMoves } {
  const rows: ListRow<Item>[] = shown.map((item) => ({ key: keyOf(item), item, leaving: false }));
  const staying = new Set(rows.map((row) => row.key));
  const was = new Set(previous.flatMap((row) => (row.leaving ? [] : [row.key])));
  const leaving: string[] = [];
  let after: string | null = null;
  for (const row of previous) {
    if (!staying.has(row.key)) {
      rows.splice(after === null ? 0 : rows.findIndex((one) => one.key === after) + 1, 0, { ...row, leaving: true });
      if (!row.leaving) leaving.push(row.key);
    }
    after = row.key;
  }
  return { rows, moves: { entering: rows.filter((row) => !row.leaving && !was.has(row.key)).map((row) => row.key), leaving } };
}

export const canMove = (element: Element) => typeof element.animate === "function" && !motionIsReduced();

function timing() {
  const root = getComputedStyle(document.documentElement);
  return {
    fade: Number.parseFloat(root.getPropertyValue("--duration-quick")) || 0,
    collapse: Number.parseFloat(root.getPropertyValue("--duration-surface")) || 0,
    easing: root.getPropertyValue("--ease-out").trim() || "ease-out",
  };
}

function clipWhile(element: HTMLElement, moving: Animation) {
  element.style.overflow = "clip";
  const done = () => element.style.removeProperty("overflow");
  moving.addEventListener("finish", done);
  moving.addEventListener("cancel", done);
}

export function stopMoving(element: Element) {
  for (const moving of element.getAnimations?.() ?? []) moving.cancel();
}

export function leave(row: HTMLElement, collapse: boolean): Animation {
  const { fade, collapse: shrink, easing } = timing();
  const faded = row.animate({ opacity: [1, 0] }, { duration: fade, easing, fill: "forwards" });
  if (!collapse) return faded;
  const { height, borderBottomWidth } = getComputedStyle(row);
  const shrunk = row.animate(
    { height: [height, borderBottomWidth], minHeight: [height, borderBottomWidth], marginBottom: ["0px", `-${borderBottomWidth}`] },
    { duration: shrink, delay: fade, easing, fill: "both" },
  );
  clipWhile(row, shrunk);
  return shrunk;
}

function gainedRule(row: HTMLElement): string {
  const above = row.previousElementSibling;
  if (row.nextElementSibling || !(above instanceof HTMLElement) || "leaving" in above.dataset) return "0px";
  return getComputedStyle(above).borderBottomWidth;
}

export function enter(row: HTMLElement, { expand, afterLeave }: { expand: boolean; afterLeave: boolean }) {
  const { fade, collapse, easing } = timing();
  const start = afterLeave ? fade : 0;
  if (expand) {
    const { height } = getComputedStyle(row);
    const grown = row.animate(
      { height: ["0px", height], minHeight: ["0px", height], marginTop: [`-${gainedRule(row)}`, "0px"] },
      { duration: collapse, delay: start, easing, fill: "backwards" },
    );
    clipWhile(row, grown);
  }
  row.animate({ opacity: [0, 1] }, { duration: fade, delay: start + (expand ? collapse : 0), easing, fill: "backwards" });
}

export function resize(box: HTMLElement, from: number) {
  const { fade, collapse, easing } = timing();
  const to = box.getBoundingClientRect().height;
  if (Math.abs(to - from) >= 1) clipWhile(box, box.animate({ height: [`${from}px`, `${to}px`] }, { duration: collapse, easing }));
  box.firstElementChild?.animate({ opacity: [0, 1] }, { duration: fade, easing, fill: "backwards" });
}

export function handFocus(leaving: HTMLElement, candidates: readonly (HTMLElement | undefined)[], fallback: HTMLElement | null) {
  const active = document.activeElement;
  if (!(active instanceof HTMLElement) || !leaving.contains(active)) return;
  const action = active.dataset.rowAction;
  const selector = action ? `[data-row-action="${action}"]` : "a";
  const target = candidates.flatMap((row) => row?.querySelector<HTMLElement>(selector) ?? [])[0];
  if (target) return target.focus();
  if (!fallback) return;
  fallback.tabIndex = -1;
  fallback.addEventListener("blur", () => fallback.removeAttribute("tabindex"), { once: true });
  fallback.focus();
}
