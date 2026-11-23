export function pageGutter(): number {
  const root = getComputedStyle(document.documentElement);
  return (parseFloat(root.getPropertyValue("--spacing-edge")) || 0) * (parseFloat(root.fontSize) || 0);
}
