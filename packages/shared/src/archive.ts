import type { EntityRecord } from "./fields/entity-values.js";
import type { EntitySlug } from "./registry.js";

export const archiveCountsPath = "/api/archive/counts";
export const archiveFinishedPath = "/api/archive/finished";

export interface ArchiveCounts {
  archived: Record<EntitySlug, number>;
  finished: number;
}

export const isArchived = <T extends Pick<EntityRecord, "archivedAt">>(record: T): record is T & { archivedAt: string } => record.archivedAt !== null;
