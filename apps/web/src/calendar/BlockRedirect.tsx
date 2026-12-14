import { blockTimes, blockType, copy, type EntityRecord, isDeletedDay, opensOn, readReminder, routineStatus, seriesShapeOf, type WeekStart, zonedWall } from "@nextrole/shared";
import { Navigate, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useToday } from "../hooks/use-today";
import { browserTimeZone } from "../api/client";
import { isGone } from "../api/query-client";
import { LoadError } from "../components/LoadError";
import { Page } from "../components/Page";
import { useEntity } from "../entities/api";
import { useWeekStart } from "../settings/api";
import { showMessageToast } from "../undo/undo";
import { plannerPath, routineBlockIn } from "../planner/paths";
import { calendarPath } from "./paths";

export function BlocksRedirect() {
  return <Navigate to={calendarPath} replace />;
}

const { keys, start: startField } = seriesShapeOf(blockType);

function openedOf(record: EntityRecord, today: string, timeZone: string, weekStart: WeekStart): Record<string, string> {
  const series = record.values[keys.link];
  const seriesDay = record.values[keys.day];
  const start = blockTimes(record.values)?.start;
  const day = start ? zonedWall(start, timeZone).day : null;
  if (typeof series === "string" && typeof seriesDay === "string") return { ...(day && { day }), block: series, on: seriesDay };
  const rule = readReminder(record.values[startField.key]);
  if (!rule || rule.repeat === "never") return { ...(day && { day }), block: record.id };
  const on = opensOn(rule, today, timeZone, weekStart);
  return { day: on, block: record.id, on };
}

export function BlockRedirect() {
  const { id } = useParams({ strict: false }) as { id: string };
  const query = useEntity(blockType, id);
  const navigate = useNavigate();
  const deleted = query.data !== undefined && isDeletedDay(query.data.values);
  const gone = isGone(query.error) || deleted;
  const loaded = query.data !== undefined;
  const today = useToday();
  const record = deleted ? undefined : query.data;
  const weekStart = useWeekStart();
  const left = useRef(false);

  useEffect(() => {
    if (left.current || (!gone && !record)) return;
    left.current = true;
    if (gone) showMessageToast(copy.calendar.blockGone);
    if (record && routineStatus(record.values) === "live") void navigate({ to: plannerPath, search: routineBlockIn(record.id), replace: true });
    else void navigate({ to: calendarPath, search: record ? openedOf(record, today, browserTimeZone(), weekStart) : {}, replace: true });
  }, [gone, record, today, navigate, weekStart]);

  if (loaded || gone || !query.error) return null;
  const title = copy.common.loadError(blockType.labels.title.one);
  return (
    <Page title={copy.app.nav.calendar} layout="collection">
      <LoadError title={title} error={query.error} onRetry={() => void query.refetch()} />
    </Page>
  );
}
