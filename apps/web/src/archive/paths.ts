import type { EntityType } from "@nextrole/shared";

export const archivePagePath = "/archive";
export const archivedPath = (type: EntityType) => `${archivePagePath}/${type.slug}`;
