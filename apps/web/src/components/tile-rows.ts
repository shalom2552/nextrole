export function tilesAcross(width: number, tile: number, gap: number): number {
  const fit = Math.floor((width + gap) / (tile + gap));
  return Number.isNaN(fit) ? 1 : Math.max(fit, 1);
}

export function tileRows(count: number, across: number): number[] {
  if (count <= 0) return [];
  const rows = Math.ceil(count / Math.max(1, across));
  const base = Math.floor(count / rows);
  const extra = count % rows;
  return Array.from({ length: rows }, (_, row) => base + (row < extra ? 1 : 0));
}

const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

export function tileGrid(count: number, across: number): { columns: number; spans: number[] } {
  const rows = tileRows(count, across);
  const columns = rows.reduce((all, size) => (all * size) / gcd(all, size), 1);
  return { columns, spans: rows.flatMap((size) => Array.from({ length: size }, () => columns / size)) };
}

export function equalGrid(count: number, across: number): { columns: number; spans: number[] } {
  const [columns = 1] = tileRows(count, across);
  return { columns, spans: Array.from({ length: count }, () => 1) };
}
