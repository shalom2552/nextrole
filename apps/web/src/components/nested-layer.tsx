import { createContext, type ReactNode, useContext } from "react";

const NestedContext = createContext(false);

export function NestedLayer({ children, nested = true }: { children: ReactNode; nested?: boolean }) {
  return <NestedContext.Provider value={nested}>{children}</NestedContext.Provider>;
}

export function useNestedLayer(): boolean {
  return useContext(NestedContext);
}
