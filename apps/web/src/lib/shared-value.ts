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

export function useTakeRequest(request: SharedValue<boolean>, take: () => void) {
  const asked = useSharedValue(request);
  const latest = useRef(take);
  latest.current = take;
  useEffect(() => {
    if (!asked) return;
    request.set(false);
    latest.current();
  }, [asked, request]);
}
