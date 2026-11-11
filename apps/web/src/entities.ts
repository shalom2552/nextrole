import type { LucideIcon } from "lucide-react";

export interface EntityType {
  slug: string;
  label: string;
  icon: LucideIcon;
}

export const entityTypes: readonly EntityType[] = [];
