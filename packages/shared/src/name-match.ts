export const nameRanks = { exact: 0, prefix: 1, wordStart: 2, contains: 3, otherField: 4 } as const;

export function wordStartPattern(term: string): string {
  return `(^|[\\s/(.,&+_'"-])${term.replace(/[\\^$.|?*+()[\]{}]/g, "\\$&")}`;
}

export function nameRank(name: string, term: string): number | null {
  const lowerName = name.toLowerCase();
  const lowerTerm = term.toLowerCase();
  if (lowerName === lowerTerm) return nameRanks.exact;
  if (lowerName.startsWith(lowerTerm)) return nameRanks.prefix;
  if (new RegExp(wordStartPattern(term), "i").test(name)) return nameRanks.wordStart;
  if (lowerName.includes(lowerTerm)) return nameRanks.contains;
  return null;
}

export function wordsRank(name: string, term: string): number | null {
  const words = term.trim().split(/\s+/);
  const [first = "", ...rest] = words;
  if (rest.length === 0) return nameRank(name, first);
  if (!words.every((word) => new RegExp(wordStartPattern(word), "i").test(name))) return null;
  if (name.toLowerCase() === words.join(" ").toLowerCase()) return nameRanks.exact;
  return name.toLowerCase().startsWith(first.toLowerCase()) ? nameRanks.prefix : nameRanks.wordStart;
}
