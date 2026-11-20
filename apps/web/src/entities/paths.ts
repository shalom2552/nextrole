import { copy, type EntityType } from "@nextrole/shared";
import type { PageParent } from "../components/Page";

export function listPath(type: EntityType): string {
  return `/${type.slug}`;
}

export function listParent(type: EntityType): PageParent {
  return { to: listPath(type), label: type.labels.title.many };
}

export function newPath(type: EntityType): string {
  return `/${type.slug}/new`;
}

export function newLabel(type: EntityType): string {
  return copy.records.page.new(type.labels);
}

export function recordPath(type: EntityType, id: string): string {
  return `/${type.slug}/${id}`;
}
