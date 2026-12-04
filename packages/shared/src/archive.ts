import type { EntitySlug } from "./registry.js";

export const archiveCountsPath = "/api/archive/counts";

export interface ArchiveCounts {
  archived: Record<EntitySlug, number>;
  finished: number;
}
