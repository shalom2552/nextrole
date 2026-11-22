import { useBelow } from "./use-below";

export function useIsMobile() {
  return useBelow("md");
}
