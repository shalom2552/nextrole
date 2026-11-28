export function followSystem(query: string, choice: string, apply: (matches: boolean) => void) {
  const media = window.matchMedia(query);
  const run = () => apply(media.matches);
  run();
  if (choice !== "system") return undefined;
  media.addEventListener("change", run);
  return () => media.removeEventListener("change", run);
}
