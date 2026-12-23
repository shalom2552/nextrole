import {
  type CustomFieldDefinition,
  type DoneField,
  type DoneSync,
  doneFieldOf,
  doneFieldsOf,
  doneOptionSync,
  doneRule,
  doneState,
  type EntityType,
  type EntityValues,
  movesOnDone,
  openState,
  type Option,
} from "@nextrole/shared";
import type { QueryClient } from "@tanstack/react-query";
import { customFieldsOf, optionListKeyOf } from "./keys";

export function cachedDoneField(queryClient: QueryClient, type: EntityType): DoneField | undefined {
  const field = doneFieldOf(queryClient.getQueryData<CustomFieldDefinition[]>(customFieldsOf(type.slug)) ?? []);
  const options = field && queryClient.getQueryData<Option[]>(optionListKeyOf(field.list));
  return options && !options.some((option) => option.id === field.done) ? undefined : field;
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

export function syncedKeys(type: EntityType, sync: DoneSync | null): string[] {
  if (!sync) return [];
  return [...Object.keys(sync.values), ...(sync.emptied ? [sync.emptied.key] : []), ...(sync.rolls ? [doneRule(type).due] : [])];
}

export interface PickAim {
  aim: boolean;
  rolls: boolean;
}

export function pickAimOf(queryClient: QueryClient, type: EntityType, values: EntityValues, current: (id: string) => EntityValues | undefined, ids: readonly string[]): PickAim | undefined {
  const state = doneFieldsOf(type)?.state;
  if (!state || Object.hasOwn(values, state)) return undefined;
  const sync = doneSyncOf(queryClient, type, values);
  const derived = sync?.values[state];
  if (derived === undefined) return undefined;
  const rolls = sync?.rolls === true && ids.some((id) => movesOnDone(type, current(id) ?? {}));
  return { aim: derived === doneState, rolls };
}

export function aimedOnto(field: DoneField, type: EntityType, values: EntityValues, aim: boolean): EntityValues {
  const now = values[field.id];
  const shown = aim ? (movesOnDone(type, values) ? null : field.done) : now === field.done ? null : now;
  return shown === now ? values : { ...values, [field.id]: shown };
}

export function aimedValues(field: DoneField | undefined, type: EntityType, values: EntityValues, aim: boolean): EntityValues {
  let next = field ? aimedOnto(field, type, values, aim) : values;
  const state = doneFieldsOf(type)?.state;
  if (state && !(aim && movesOnDone(type, values))) {
    const shown = aim ? doneState : openState;
    if (next[state] !== shown) next = { ...next, [state]: shown };
  }
  return next;
}
