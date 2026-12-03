import { useEffect, useRef, useSyncExternalStore } from "react";

export class SharedValue<T> {
  private readonly listeners = new Set<() => void>();
  constructor(private value: T) {}
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  readonly get = () => this.value;
  readonly set = (value: T) => {
    if (Object.is(value, this.value)) return;
    this.value = value;
    for (const listener of this.listeners) listener();
  };
}

export function useSharedValue<T>(of: SharedValue<T>): T {
  return useSyncExternalStore(of.subscribe, of.get);
}

export class Request {
  private readonly takers = new Set<() => void>();
  readonly listen = (take: () => void) => {
    this.takers.add(take);
    return () => {
      this.takers.delete(take);
    };
  };
  readonly ask = (): boolean => {
    const taker = [...this.takers].at(-1);
    taker?.();
    return taker !== undefined;
  };
}

export function useTakeRequest(request: Request, take: () => void) {
  const latest = useRef(take);
  latest.current = take;
  useEffect(() => request.listen(() => latest.current()), [request]);
}
