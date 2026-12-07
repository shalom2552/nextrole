import { createContext, type ReactNode, useContext } from "react";

const NestedContext = createContext(false);

export function NestedLayer({ children }: { children: ReactNode }) {
  return <NestedContext.Provider value={true}>{children}</NestedContext.Provider>;
}

export function TopLayer({ children }: { children: ReactNode }) {
  return <NestedContext.Provider value={false}>{children}</NestedContext.Provider>;
}

export function useNestedLayer(): boolean {
  return useContext(NestedContext);
}
