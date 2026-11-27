import type { EntityRecord } from "../fields/entity-values.js";

export interface RecentInteractions {
  interactions: readonly EntityRecord[];
  next: string | null;
}
