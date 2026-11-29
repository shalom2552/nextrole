export const updatedKey = "updatedAt";

export const inOrder = (keys: readonly string[], order: readonly string[]): readonly string[] => {
  const kept = new Set(keys);
  return order.filter((key) => kept.has(key));
};

export const isSameKeys = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((key, index) => key === b[index]);

export function toggleKey(keys: readonly string[], order: readonly string[], key: string): readonly string[] {
  const next = new Set(keys);
  if (!next.delete(key)) next.add(key);
  return order.filter((one) => next.has(one));
}
