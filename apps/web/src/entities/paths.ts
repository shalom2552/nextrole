import type { EntityType, EntityValues } from "@jobtracker/shared";
import type { BackTo } from "../components/Page";

export function listPath(type: EntityType): string {
  return `/${type.slug}`;
}

export function backToList(type: EntityType): BackTo {
  return { to: listPath(type), label: `Back to ${type.labels.plural}` };
}

export function newPath(type: EntityType): string {
  return `/${type.slug}/new`;
}

export function recordPath(type: EntityType, id: string): string {
  return `/${type.slug}/${id}`;
}

// The create dialog's "Full form" carries what was typed to the new record page in history state.
declare module "@tanstack/history" {
  interface HistoryState {
    entityDraft?: EntityValues;
  }
}
