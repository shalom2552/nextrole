import { focusLost, focusLostOrOnToast, focusPastToast } from "@/lib/focus-lost";
import { nearestTarget } from "../components/focus-handoff";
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

function play(element: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes, options: KeyframeAnimationOptions): Animation {
  const moving = element.animate(keyframes, options);
  moving.ready.then(
    () => {
      if (moving.playState === "running") moving.startTime = performance.now();
    },
    () => {},
  );
  return moving;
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

function ruleAbove(row: HTMLElement): string {
  const above = row.previousElementSibling;
  if (row.nextElementSibling || !(above instanceof HTMLElement) || "leaving" in above.dataset) return "0px";
  return getComputedStyle(above).borderBottomWidth;
}

export function leave(row: HTMLElement, collapse: boolean): Animation {
  const { fade, collapse: shrink, easing } = timing();
  const faded = play(row, { opacity: [1, 0] }, { duration: fade, easing, fill: "forwards" });
  if (!collapse) return faded;
  const { height, borderBottomWidth } = getComputedStyle(row);
  const shrunk = play(
    row,
    {
      height: [height, borderBottomWidth],
      minHeight: [height, borderBottomWidth],
      marginTop: ["0px", `-${ruleAbove(row)}`],
      marginBottom: ["0px", `-${borderBottomWidth}`],
    },
    { duration: shrink, delay: fade, easing, fill: "both" },
  );
  clipWhile(row, shrunk);
  return shrunk;
}

export function enter(row: HTMLElement, { expand, afterLeave }: { expand: boolean; afterLeave: boolean }) {
  const { fade, collapse, easing } = timing();
  const start = afterLeave ? fade : 0;
  if (expand) {
    const { height, borderBottomWidth } = getComputedStyle(row);
    const grown = play(
      row,
      {
        height: [borderBottomWidth, height],
        minHeight: [borderBottomWidth, height],
        marginTop: [`-${ruleAbove(row)}`, "0px"],
        marginBottom: [`-${borderBottomWidth}`, "0px"],
      },
      { duration: collapse, delay: start, easing, fill: "backwards" },
    );
    clipWhile(row, grown);
  }
  play(row, { opacity: [0, 1] }, { duration: fade, delay: start + (expand ? collapse : 0), easing, fill: "backwards" });
}

export function resize(box: HTMLElement, from: number) {
  const { fade, collapse, easing } = timing();
  const to = box.getBoundingClientRect().height;
  if (Math.abs(to - from) >= 1) clipWhile(box, play(box, { height: [`${from}px`, `${to}px`] }, { duration: collapse, easing }));
  const shown = box.firstElementChild;
  if (shown) play(shown, { opacity: [0, 1] }, { duration: fade, easing, fill: "backwards" });
}

export interface Handoff {
  action: string | undefined;
  to: string | null;
}

interface RowMotion<Item> {
  rows: readonly ListRow<Item>[];
  moves: RowMoves;
  list: HTMLUListElement | null;
  frame: HTMLElement;
  swapped: boolean;
  handoffs: Map<string, Handoff>;
  gone: (key: string) => void;
}

const focusTarget = (row: Element | undefined, action: string | undefined) => row?.querySelector<HTMLElement>(action ? `[data-row-action="${action}"]` : "a") ?? undefined;

interface HeldFocus {
  key: string;
  action: string | undefined;
}

export function focusedRow<Item>(list: HTMLUListElement | null, rows: readonly ListRow<Item>[]): HeldFocus | null {
  const active = document.activeElement;
  if (!list || !(active instanceof HTMLElement)) return null;
  const row = rows[[...list.children].findIndex((child) => child.contains(active))];
  return row ? { key: row.key, action: active.dataset.rowAction } : null;
}

export function keepFocus<Item>(list: HTMLUListElement | null, rows: readonly ListRow<Item>[], { key, action }: HeldFocus) {
  const element = list?.children[rows.findIndex((row) => row.key === key && !row.leaving)];
  const target = focusTarget(element, action);
  if (target && focusLost()) target.focus();
}

export function moveRows<Item>({ rows, moves, list, frame, swapped, handoffs, gone }: RowMotion<Item>) {
  const elements = list ? [...list.children].filter((child): child is HTMLElement => child instanceof HTMLElement) : [];
  const matched = elements.length === rows.length;
  const indexOf = (key: string) => rows.findIndex((row) => row.key === key);
  const at = (key: string | null) => (matched && key !== null ? elements[indexOf(key)] : undefined);
  const body = frame.closest<HTMLElement>("[data-slot=widget-body]");
  const moving = matched && canMove(frame);
  const allLeaving = rows.every((row) => row.leaving);

  function handFocus(leaving: HTMLElement, key: string): Handoff | undefined {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement) || !leaving.contains(active)) return undefined;
    const action = active.dataset.rowAction;
    const index = indexOf(key);
    const staying = rows.flatMap((row) => (row.leaving ? [] : [row.key]));
    const before = rows.slice(0, index).filter((row) => !row.leaving).length;
    const near = nearestTarget(staying, before, (key) => focusTarget(at(key), action));
    if (near) {
      near.target.focus();
      return { action, to: near.key };
    }
    if (!body) return undefined;
    body.tabIndex = -1;
    body.addEventListener("blur", () => body.removeAttribute("tabindex"), { once: true });
    body.focus();
    return { action, to: null };
  }

  function focusBack(back: HTMLElement, { action, to }: Handoff) {
    const active = document.activeElement;
    const handed = to === null ? active === body : active !== null && active === focusTarget(at(to), action);
    const target = focusTarget(back, action);
    if (target && (handed || focusLostOrOnToast())) focusPastToast(target);
  }

  for (const key of moves.leaving) {
    const element = at(key);
    if (!element) {
      gone(key);
      continue;
    }
    const handoff = handFocus(element, key);
    if (handoff) handoffs.set(key, handoff);
    element.inert = true;
    element.dataset.leaving = "";
    if (!moving) {
      gone(key);
      continue;
    }
    stopMoving(element);
    leave(element, !allLeaving).addEventListener("finish", () => gone(key));
  }
  for (const key of moves.entering) {
    const element = at(key);
    if (!element) continue;
    if (moving) {
      stopMoving(element);
      element.inert = false;
      delete element.dataset.leaving;
      enter(element, { expand: !swapped, afterLeave: moves.leaving.length > 0 });
    }
    const handoff = handoffs.get(key);
    if (!handoff) continue;
    handoffs.delete(key);
    focusBack(element, handoff);
  }
}
