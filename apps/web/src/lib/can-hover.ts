export function canHover(): boolean {
  return window.matchMedia("(any-hover: hover)").matches;
}
