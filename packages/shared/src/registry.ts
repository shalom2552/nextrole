import { contactType } from "./entities/contacts.js";
import { organizationType } from "./entities/organizations.js";
import type { EntitySlugOf, EntityType } from "./entity-types.js";

// A type joins when its phase builds its table.
export const entityTypes = [organizationType, contactType] as const satisfies readonly EntityType[];

export type EntitySlug = EntitySlugOf<typeof entityTypes>;

export type EntityParts<Part, Slug extends string = EntitySlug> = { readonly [S in Slug]: Part };
