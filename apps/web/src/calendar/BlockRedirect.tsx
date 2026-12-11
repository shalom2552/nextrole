import { blockTimes, blockType, copy, daysAfter, type EntityRecord, nextReminder, readReminder, reminderDay, seriesShapeOf, zonedWall } from "@nextrole/shared";
import { Navigate, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { useToday } from "../hooks/use-today";
import { browserTimeZone } from "../api/client";
import { isGone } from "../api/query-client";
import { LoadError } from "../components/LoadError";
import { Page } from "../components/Page";
import { useEntity } from "../entities/api";
import { showMessageToast } from "../undo/undo";
import { calendarPath } from "./paths";

export function BlocksRedirect() {
  return <Navigate to={calendarPath} replace />;
}

const { keys, start: startField } = seriesShapeOf(blockType);

function openedOf(record: EntityRecord, today: string, timeZone: string): Record<string, string> {
  const series = record.values[keys.link];
  const seriesDay = record.values[keys.day];
  const start = blockTimes(record.values)?.start;
  const day = start ? zonedWall(start, timeZone).day : null;
  if (typeof series === "string" && typeof seriesDay === "string") return { ...(day && { day }), block: series, on: seriesDay };
  const rule = readReminder(record.values[startField.key]);
  if (!rule || rule.repeat === "never") return { ...(day && { day }), block: record.id };
  const first = reminderDay(rule, timeZone);
  const on = first >= today ? first : reminderDay(nextReminder(rule, daysAfter(today, -1), timeZone) ?? rule, timeZone);
  return { day: on, block: record.id, on };
}

export function BlockRedirect() {
  const { id } = useParams({ strict: false }) as { id: string };
  const query = useEntity(blockType, id);
  const navigate = useNavigate();
  const gone = isGone(query.error);
  const loaded = query.data !== undefined;
  const today = useToday();
  const record = query.data;
  const left = useRef(false);

  useEffect(() => {
    if (left.current || (!gone && !record)) return;
    left.current = true;
    if (gone) showMessageToast(copy.calendar.blockGone);
    void navigate({ to: calendarPath, search: record ? openedOf(record, today, browserTimeZone()) : {}, replace: true });
  }, [gone, record, today, navigate]);

  if (loaded || gone || !query.error) return null;
  const title = copy.common.loadError(blockType.labels.title.one);
  return (
    <Page title={copy.app.nav.calendar} layout="collection">
      <LoadError title={title} error={query.error} onRetry={() => void query.refetch()} />
    </Page>
  );
}
