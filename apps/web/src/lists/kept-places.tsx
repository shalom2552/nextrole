import { createContext, type ReactNode, useCallback, useContext, useState } from "react";
import { steadyOrder } from "../components/steady-order";

interface Grouped<Row> {
  key: string | null;
  rows: readonly Row[];
}

const AddedHere = createContext<((id: string) => void) | null>(null);

export const useAddedHere = () => useContext(AddedHere);

export function AddedRows({ onAdded, children }: { onAdded: (id: string) => void; children: ReactNode }) {
  return <AddedHere.Provider value={onAdded}>{children}</AddedHere.Provider>;
}

function holding<Row extends object, Group extends Grouped<Row>>(groups: readonly Group[], before: readonly Group[], held: string | null, keyOf: (row: Row) => string): readonly Group[] {
  const row = held === null ? undefined : groups.flatMap((group) => group.rows).find((one) => keyOf(one) === held);
  const has = (group: Group) => group.rows.some((one) => keyOf(one) === held);
  const homes = before.filter(has);
  if (!row || homes.length === 0) return groups;
  const next = groups.map((group) => {
    const home = homes.some((one) => one.key === group.key);
    if (home === has(group)) return group;
    return { ...group, rows: home ? [...group.rows, row] : group.rows.filter((one) => keyOf(one) !== held) };
  });
  for (const home of homes) {
    if (next.some((group) => group.key === home.key)) continue;
    const later = before.slice(before.indexOf(home) + 1).map((group) => group.key);
    const at = next.findIndex((group) => later.includes(group.key));
    next.splice(at < 0 ? next.length : at, 0, { ...home, rows: [row] });
  }
  return next;
}

function placed<Row extends object, Group extends Grouped<Row>>(groups: readonly Group[], before: readonly Group[], added: readonly string[], keyOf: (row: Row) => string): Group[] {
  return groups.map((group) => {
    const was = before.find((one) => one.key === group.key)?.rows.map(keyOf) ?? [];
    const steady = steadyOrder(was, group.rows, keyOf);
    const first = added.flatMap((id) => steady.filter((row) => keyOf(row) === id));
    return { ...group, rows: first.length === 0 ? steady : [...first, ...steady.filter((row) => !first.includes(row))] };
  });
}

interface Kept<Group> {
  from: string;
  groups: readonly Group[] | undefined;
  placed: readonly Group[] | undefined;
  added: readonly string[];
  held: string | null;
}

export function useKeptPlaces<Row extends object, Group extends Grouped<Row>>(groups: readonly Group[] | undefined, keyOf: (row: Row) => string, from: string, held: string | null = null) {
  const [kept, setKept] = useState<Kept<Group>>({ from, groups, placed: groups, added: [], held });
  const onAdded = useCallback((id: string) => setKept((was) => ({ ...was, groups: undefined, added: [...was.added, id] })), []);
  if (kept.from === from && kept.groups === groups && kept.held === held) return { groups: kept.placed, onAdded };
  const fresh = kept.from !== from || kept.placed === undefined || groups === undefined;
  const added = kept.from === from ? kept.added : [];
  const before = fresh ? groups : kept.placed;
  const next = groups && before && placed(holding(groups, before, held, keyOf), before, added, keyOf);
  setKept({ from, groups, placed: next, added, held });
  return { groups: next, onAdded };
}
