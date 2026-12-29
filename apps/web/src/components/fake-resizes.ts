export function fakeResizes() {
  const callbacks: ((entries: ResizeObserverEntry[]) => void)[] = [];
  const Observer = window.ResizeObserver;
  window.ResizeObserver = class {
    constructor(callback: (entries: ResizeObserverEntry[]) => void) {
      callbacks.push(callback);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  return {
    resized: () => {
      for (const callback of callbacks) callback([]);
    },
    restore: () => {
      window.ResizeObserver = Observer;
    },
  };
}

export function sized(element: HTMLElement, height: () => number) {
  element.getBoundingClientRect = () => new DOMRect(0, 0, 0, height());
}
