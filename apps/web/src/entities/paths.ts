import type { EntityType, EntityValues } from "@jobtracker/shared";
import type { PageParent } from "../components/Page";

export function listPath(type: EntityType): string {
  return `/${type.slug}`;
}

export function listParent(type: EntityType): PageParent {
  return { to: listPath(type), label: type.labels.plural };
}

export function newPath(type: EntityType): string {
  return `/${type.slug}/new`;
}

export function newLabel(type: EntityType): string {
  return `New ${type.labels.singular.toLowerCase()}`;
}

export function recordPath(type: EntityType, id: string): string {
  return `/${type.slug}/${id}`;
}

declare module "@tanstack/history" {
  interface HistoryState {
    entityDraft?: EntityValues;
  }
}
