import type { EntityRecord } from "./fields/entity-values.js";
import type { EntitySlug } from "./registry.js";

export const archiveCountsPath = "/api/archive/counts";

export type ArchiveCounts = Record<EntitySlug, number>;

export const isArchived = <T extends Pick<EntityRecord, "archivedAt">>(record: T): record is T & { archivedAt: string } => record.archivedAt !== null;
