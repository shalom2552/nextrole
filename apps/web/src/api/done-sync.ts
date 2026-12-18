import {
  canMarkDone,
  type CustomFieldDefinition,
  type DoneField,
  type DoneSync,
  doneFieldOf,
  doneFieldsOf,
  doneOptionSync,
  type EntityType,
  type EntityValues,
  type ReminderState,
} from "@nextrole/shared";
import type { QueryClient } from "@tanstack/react-query";
import { customFieldsOf } from "./keys";
import { aimTick, tickKey } from "./pending-ticks";

export function cachedDoneField(queryClient: QueryClient, type: EntityType): DoneField | undefined {
  if (!canMarkDone(type.slug)) return undefined;
  return doneFieldOf(queryClient.getQueryData<CustomFieldDefinition[]>(customFieldsOf(type.slug)) ?? []);
}

export function doneSyncOf(queryClient: QueryClient, type: EntityType, values: EntityValues): DoneSync | null {
  const field = cachedDoneField(queryClient, type);
  return field ? doneOptionSync(field, values, "update") : null;
}

export function syncedOnto(current: EntityValues, sync: DoneSync): EntityValues {
  const { emptied } = sync;
  const values = { ...current, ...sync.values };
  return emptied && current[emptied.key] === emptied.option ? { ...values, [emptied.key]: null } : values;
}

export function syncedKeys(sync: DoneSync | null): string[] {
  if (!sync) return [];
  return [...Object.keys(sync.values), ...(sync.emptied ? [sync.emptied.key] : [])];
}

export function aimSynced(queryClient: QueryClient, type: EntityType, ids: readonly string[], values: EntityValues, on: boolean) {
  const state = doneFieldsOf(type)?.state;
  if (!state || Object.hasOwn(values, state)) return;
  const derived = doneSyncOf(queryClient, type, values)?.values[state];
  if (derived === undefined) return;
  for (const id of ids) aimTick(queryClient, tickKey(type.slug, id), on ? derived === ("done" satisfies ReminderState) : undefined);
}
