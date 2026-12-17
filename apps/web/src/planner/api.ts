import {
  blockType,
  type ChangeKind,
  copy,
  type RoutineBlock,
  type RoutineEdits,
  type RoutineValues,
  routineBlockPath,
  routineDeletePath,
  routinePath,
  routineQuery,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, type QueryKey, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiRequest, browserTimeZone } from "../api/client";
import { datedRoot, entitiesKey, notificationsKey, searchKey, todayRoot } from "../api/keys";
import { answered, enqueue, gateOf, hold, lineOf, markStale } from "../calendar/write-lines";
import { recordKey } from "../entities/api";
import { focusMainColumnIfLost } from "../components/page-scroller";
import { useUndoableMutation } from "../undo/undo";

export const routineRoot = [...entitiesKey, "routine"];

const routineKey = (timeZone: string) => [...routineRoot, timeZone];

const lineKey = (id: string) => `routine:${id}`;

type Values = Omit<RoutineBlock, "id">;

const valuesOf = ({ id: _, ...values }: RoutineBlock): Values => values;

const routineDays: readonly QueryKey[] = [datedRoot, todayRoot];

const bellOf = (block: RoutineBlock, edits: RoutineEdits = {}): readonly QueryKey[] => (block.remind !== null || edits.remind !== undefined ? [notificationsKey] : []);

const staleAfter = (block: RoutineBlock, edits: RoutineEdits): readonly QueryKey[] => [
  ...routineDays,
  ...bellOf(block, edits),
  recordKey(blockType, block.id),
  ...(edits.name === undefined ? [] : [searchKey]),
];

function forgetDays(queryClient: QueryClient, id?: string) {
  for (const queryKey of id === undefined ? routineDays : [...routineDays, recordKey(blockType, id)]) queryClient.removeQueries({ queryKey, type: "inactive" });
}

const said = (kind: ChangeKind) => ({ kind, thing: copy.terms.routineBlock });

export function useRoutine() {
  const timeZone = browserTimeZone();
  return useQuery({ queryKey: routineKey(timeZone), queryFn: () => apiRequest<RoutineBlock[]>(routineQuery(timeZone)) });
}

function putBlock(queryClient: QueryClient, timeZone: string, id: string, values: Values | null) {
  queryClient.setQueryData<RoutineBlock[]>(routineKey(timeZone), (blocks) => {
    if (!blocks) return blocks;
    const others = blocks.filter((block) => block.id !== id);
    if (!values) return others;
    const placed = { id, ...values };
    return blocks.some((block) => block.id === id) ? blocks.map((block) => (block.id === id ? placed : block)) : [...blocks, placed];
  });
}

function cacheAnswer(queryClient: QueryClient, timeZone: string, block: RoutineBlock, write: number) {
  forgetDays(queryClient, block.id);
  const values = valuesOf(block);
  answered(queryClient, lineKey(block.id), write, values, () => putBlock(queryClient, timeZone, block.id, values));
}

interface RoutineWrites {
  create: (values: RoutineValues) => Promise<RoutineBlock>;
  save: (block: RoutineBlock, edits: RoutineEdits, kind: ChangeKind) => Promise<void>;
  remove: (block: RoutineBlock) => void;
  pause: () => () => void;
}

export function useRoutineWrites(): RoutineWrites {
  const queryClient = useQueryClient();
  const timeZone = browserTimeZone();
  const { mutateAsync: post } = useUndoableMutation({
    mutationFn: (values: RoutineValues) => apiRequest<Written<RoutineBlock>>(routinePath, { method: "POST", body: { values, timeZone } }),
    said: said("added"),
    cache: (client, block) => {
      forgetDays(client);
      putBlock(client, timeZone, block.id, valuesOf(block));
    },
    refetch: [],
  });
  const { mutateAsync: patch } = useUndoableMutation({
    mutationFn: ({ id, values }: { id: string; values: RoutineEdits; write: number; kind: ChangeKind }) =>
      apiRequest<Written<RoutineBlock>>(routineBlockPath(id), { method: "PATCH", body: { values, timeZone } }),
    said: ({ kind }) => said(kind),
    cache: (client, block, { write }) => cacheAnswer(client, timeZone, block, write),
    refetch: [],
  });
  const { mutateAsync: erase } = useUndoableMutation({
    mutationFn: ({ id }: { id: string; name: string }) => apiRequest<Written<null>>(routineDeletePath(id, timeZone), { method: "DELETE" }),
    said: said("deleted"),
    errorToast: ({ name }) => copy.records.delete.error(name),
    cache: (client, _, { id }) => forgetDays(client, id),
    onSuccess: focusMainColumnIfLost,
    refetch: [],
  });

  return useMemo<RoutineWrites>(() => {
    const gate = gateOf(queryClient);
    const lineOfBlock = (block: RoutineBlock) => lineOf<Values>(gate, lineKey(block.id), block.id, valuesOf(block), routineRoot, (values) => putBlock(queryClient, timeZone, block.id, values));
    return {
      create: async (values) => {
        const release = hold(queryClient);
        try {
          const { data } = await post(values);
          markStale(gate, [...routineDays, ...bellOf(data), searchKey]);
          return data;
        } finally {
          release();
        }
      },
      save: async (block, edits, kind) => {
        const line = lineOfBlock(block);
        if (line.deleted) return;
        line.shown = { ...line.shown, ...edits };
        await enqueue(queryClient, line, staleAfter(block, edits), (write) => patch({ id: block.id, values: edits, write, kind }));
      },
      remove: (block) => {
        const line = lineOfBlock(block);
        if (line.deleted) return;
        line.deleted = true;
        enqueue(queryClient, line, [...routineDays, ...bellOf(block), searchKey], () => erase({ id: block.id, name: line.shown.name })).catch(() => {});
      },
      pause: () => hold(queryClient),
    };
  }, [queryClient, timeZone, post, patch, erase]);
}
