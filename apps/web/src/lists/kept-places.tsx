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
}

export function useKeptPlaces<Row extends object, Group extends Grouped<Row>>(groups: readonly Group[] | undefined, keyOf: (row: Row) => string, from: string) {
  const [kept, setKept] = useState<Kept<Group>>({ from, groups, placed: groups, added: [] });
  const onAdded = useCallback((id: string) => setKept((was) => ({ ...was, groups: undefined, added: [...was.added, id] })), []);
  if (kept.from === from && kept.groups === groups) return { groups: kept.placed, onAdded };
  const fresh = kept.from !== from || kept.placed === undefined || groups === undefined;
  const added = kept.from === from ? kept.added : [];
  const next = groups && placed(groups, fresh ? groups : (kept.placed ?? groups), added, keyOf);
  setKept({ from, groups, placed: next, added });
  return { groups: next, onAdded };
}
