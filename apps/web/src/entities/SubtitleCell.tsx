import type { EntityRecord, RecordSubtitle } from "@nextrole/shared";
import type { ReactNode } from "react";
import { listPart } from "./fields/list-parts";

interface SubtitleCellProps {
  subtitle: RecordSubtitle | null;
  values: EntityRecord["values"];
  today?: string;
  fallback?: ReactNode;
}

export function SubtitleCell({ subtitle, values, today, fallback = null }: SubtitleCellProps) {
  const Cell = subtitle && listPart(subtitle.field)?.Cell;
  if (!subtitle || !Cell) return fallback;
  return <Cell field={subtitle.field} value={subtitle.value} values={values} today={today} plain />;
}
