import { copy } from "./copy/index.js";
import { applicationType } from "./entities/applications.js";
import { contactType } from "./entities/contacts.js";
import { organizationType } from "./entities/organizations.js";
import type { EntitySlugOf, EntityType } from "./entity-types.js";

// A type joins when its phase builds its table.
export const entityTypes = [organizationType, contactType, applicationType] as const satisfies readonly EntityType[];

export type EntitySlug = EntitySlugOf<typeof entityTypes>;

export type EntityParts<Part, Slug extends string = EntitySlug> = { readonly [S in Slug]: Part };

export const pickRecordType = copy.server.pickRecordTypeError;

export function entityTypeOf(slug: unknown): (typeof entityTypes)[number] | undefined {
  return entityTypes.find((type) => type.slug === slug);
}

export const linkableTypes: readonly EntityType[] = entityTypes.filter((type) => type.capabilities.linkable);

export function linkableTypeOf(slug: unknown): EntityType | undefined {
  return linkableTypes.find((type) => type.slug === slug);
}
