import type { QueryClient, QueryKey } from "@tanstack/react-query";

export interface Line<Values> {
  keys: string[];
  record: string | null;
  writes: number;
  pending: number;
  queue: Promise<unknown>;
  confirmed: Values;
  shown: Values;
  deleted: boolean;
  drawn: QueryKey;
  put: (values: Values | null) => void;
}

interface Gate {
  holds: number;
  stale: QueryKey[];
  lines: Map<string, Line<unknown>>;
  became: Map<string, string>;
  reloaded: Promise<void>;
  waiting: (() => void)[];
}

const gates = new WeakMap<QueryClient, Gate>();

export function gateOf(queryClient: QueryClient): Gate {
  const known = gates.get(queryClient);
  if (known) return known;
  const gate: Gate = { holds: 0, stale: [], lines: new Map(), became: new Map(), reloaded: Promise.resolve(), waiting: [] };
  gates.set(queryClient, gate);
  return gate;
}

const holds = (outer: QueryKey, inner: QueryKey) => outer.length <= inner.length && outer.every((part, index) => part === inner[index]);

export function markStale(gate: Gate, keys: readonly QueryKey[]) {
  for (const key of keys) if (!gate.stale.some((known) => holds(known, key))) gate.stale = [...gate.stale.filter((known) => !holds(key, known)), key];
}

export function hold(queryClient: QueryClient): () => void {
  const gate = gateOf(queryClient);
  gate.holds += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    gate.holds -= 1;
    if (gate.holds > 0) return;
    const stale = gate.stale;
    gate.stale = [];
    if (stale.length > 0) gate.reloaded = Promise.all(stale.map((queryKey) => queryClient.invalidateQueries({ queryKey }))).then(() => {});
    const waiting = gate.waiting.splice(0);
    void gate.reloaded.then(() => {
      for (const done of waiting) done();
    });
  };
}

export const settled = (gate: Gate) => (gate.holds > 0 ? new Promise<void>((done) => gate.waiting.push(done)) : gate.reloaded);

export function lineOf<Values>(gate: Gate, key: string, record: string | null, base: Values, drawn: QueryKey, put: Line<Values>["put"]): Line<Values> {
  const known = gate.lines.get(key) as Line<Values> | undefined;
  if (known) return known;
  const line: Line<Values> = { keys: [key], record, writes: 0, pending: 0, queue: Promise.resolve(), confirmed: base, shown: base, deleted: false, drawn, put };
  gate.lines.set(key, line as Line<unknown>);
  return line;
}

export function draw<Values>(queryClient: QueryClient, line: Line<Values>) {
  void queryClient.cancelQueries({ queryKey: line.drawn }).then(() => line.put(line.deleted ? null : line.shown));
}

export function becomes<Values>(queryClient: QueryClient, line: Line<Values>, record: string, put: Line<Values>["put"]) {
  const gate = gateOf(queryClient);
  for (const key of line.keys) if (key !== record) gate.became.set(key, record);
  line.record = record;
  line.put = put;
  if (!line.keys.includes(record)) line.keys.push(record);
  gate.lines.set(record, line as Line<unknown>);
  draw(queryClient, line);
}

export function becameOf(gate: Gate, key: string, back: () => boolean): string | null {
  const record = gate.became.get(key);
  if (record === undefined) return null;
  if (!back()) return record;
  gate.became.delete(key);
  return null;
}

export function answered<Values>(queryClient: QueryClient, key: string, write: number, values: Values | null, apply: () => void) {
  const line = gateOf(queryClient).lines.get(key) as Line<Values> | undefined;
  if (line && values !== null) line.confirmed = values;
  if (line && (write !== line.writes || line.deleted)) return;
  if (line && values !== null) line.shown = values;
  apply();
}

export async function enqueue<Values>(queryClient: QueryClient, line: Line<Values>, stale: readonly QueryKey[], send: (write: number) => Promise<unknown>): Promise<void> {
  const gate = gateOf(queryClient);
  const release = hold(queryClient);
  const write = ++line.writes;
  const outranked = () => line.deleted && write !== line.writes;
  line.pending += 1;
  const sent = line.queue.then(() => (outranked() ? null : send(write)));
  line.queue = sent.catch(() => {});
  draw(queryClient, line);
  try {
    await sent;
  } catch (error) {
    if (outranked()) return;
    if (write === line.writes) {
      line.shown = line.confirmed;
      line.deleted = false;
      draw(queryClient, line);
    }
    throw error;
  } finally {
    markStale(gate, stale);
    line.pending -= 1;
    if (line.pending === 0) for (const key of line.keys) if (gate.lines.get(key) === line) gate.lines.delete(key);
    release();
  }
}
