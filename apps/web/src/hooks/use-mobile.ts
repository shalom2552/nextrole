import { useBelow } from "./use-below";

// The generated sidebar's phone test, on the app's breakpoint and media query, so it never disagrees with CSS.
export function useIsMobile() {
  return useBelow("md");
}
