import { applicationType } from "./entities/applications.js";
import { blockType } from "./entities/blocks.js";
import { contactType } from "./entities/contacts.js";
import { interactionType } from "./entities/interactions.js";
import { noteType } from "./entities/notes.js";
import { organizationType } from "./entities/organizations.js";
import { taskType } from "./entities/tasks.js";
import type { DoneRule, EntitySlugOf, EntityType, FieldDefinition } from "./entity-types.js";

export const entityTypes = [organizationType, contactType, applicationType, interactionType, noteType, blockType, taskType] as const satisfies readonly EntityType[];

export const recordTypes = [applicationType, organizationType, contactType, interactionType] as const satisfies readonly EntityType[];
export const libraryTypes = [noteType, taskType] as const satisfies readonly EntityType[];
export const shownTypes = [...recordTypes, ...libraryTypes] as const;

export type EntitySlug = EntitySlugOf<typeof entityTypes>;

export type EntityParts<Part, Slug extends string = EntitySlug> = { readonly [S in Slug]: Part };

export interface RecordRef<Slug extends string = EntitySlug> {
  type: Slug;
  id: string;
}

export const recordKey = ({ type, id }: RecordRef<string>) => `${type}:${id}`;

export function entityTypeOf(slug: unknown): (typeof entityTypes)[number] | undefined {
  return entityTypes.find((type) => type.slug === slug);
}

const datedOwners = new Map<string, EntityType>(entityTypes.flatMap((type) => type.fields.flatMap((field) => (field.kind === "reminder" ? [[field.key, type] as const] : []))));

export const doneRuleOf = (field: FieldDefinition): DoneRule | undefined => (field.kind === "reminder" ? datedOwners.get(field.key)?.done : undefined);

export const isDoneFor = (field: FieldDefinition, values: Readonly<Record<string, unknown>>): boolean => doneRuleOf(field)?.is(values) ?? false;

export const linkableTypes: readonly EntityType[] = entityTypes.filter((type) => type.capabilities.linkable);

export function linkableTypeOf(slug: unknown): EntityType | undefined {
  return linkableTypes.find((type) => type.slug === slug);
}

export const searchTypes: readonly EntityType[] = [...linkableTypes, blockType];

export function searchTypeOf(slug: unknown): EntityType | undefined {
  return searchTypes.find((type) => type.slug === slug);
}

export function customizableTypeOf(slug: unknown): (typeof shownTypes)[number] | undefined {
  return shownTypes.find((type) => type.slug === slug);
}
