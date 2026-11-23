import { act, fireEvent, screen } from "@testing-library/react";
import { vi } from "vitest";

export const columnHeight = 600;

export function stubColumnHeight(): () => void {
  const clientHeight = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.hasAttribute("data-kanban-column-scroller") ? columnHeight : (clientHeight?.get?.call(this) ?? 0);
    },
  });
  return () => {
    if (clientHeight) Object.defineProperty(HTMLElement.prototype, "clientHeight", clientHeight);
  };
}

function box(x: number, y: number, width: number, height: number): DOMRect {
  return { x, y, left: x, top: y, right: x + width, bottom: y + height, width, height, toJSON: () => ({}) };
}

export function placeBoard() {
  return vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    const column = this.closest("[data-slot=kanban-column]");
    const x = column ? [...document.querySelectorAll("[data-slot=kanban-column]")].indexOf(column) * 300 : 0;
    if (this.matches("[data-slot=kanban-column]")) return box(x, 0, 288, columnHeight);
    if (this.matches("[data-slot=kanban-card]")) {
      const index = Number(this.closest("[data-index]")?.getAttribute("data-index") ?? 0);
      return box(x + 6, 40 + index * 80, 276, 70);
    }
    const overlay = this.closest<HTMLElement>("[style*='position: fixed']")?.style;
    if (overlay) return box(Number.parseFloat(overlay.left), Number.parseFloat(overlay.top), Number.parseFloat(overlay.width), Number.parseFloat(overlay.height));
    return box(0, 0, 0, 0);
  });
}

export async function dragByKeys(card: HTMLElement, keys: readonly string[]): Promise<string[]> {
  const placed = placeBoard();
  card.focus();
  const said: string[] = [];
  for (const code of keys) {
    fireEvent.keyDown(document.activeElement ?? card, { code });
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    said.push(document.querySelector("[id^='DndLiveRegion']")?.textContent ?? "");
  }
  placed.mockRestore();
  return said;
}

export async function drag(name: string, keys: readonly string[]): Promise<string[]> {
  return dragByKeys(await screen.findByRole("link", { name }), keys);
}

export const columnHead = (label: string) => screen.getByRole("heading", { name: new RegExp(`^${label} \\d+$`) });

export async function mouseDrag(from: HTMLElement, startX: number, toX: number) {
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));
  fireEvent.mouseDown(from, { button: 0, clientX: startX, clientY: 20 });
  fireEvent.mouseMove(document, { clientX: startX + 10, clientY: 20 });
  await settle();
  fireEvent.mouseMove(document, { clientX: toX, clientY: 200 });
  await settle();
  fireEvent.mouseUp(document, { clientX: toX, clientY: 200 });
  await settle();
}
