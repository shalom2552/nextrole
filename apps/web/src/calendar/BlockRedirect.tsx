import { blockTimes, blockType, copy, zonedWall } from "@nextrole/shared";
import { Navigate, useNavigate, useParams } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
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

export function BlockRedirect() {
  const { id } = useParams({ strict: false }) as { id: string };
  const query = useEntity(blockType, id);
  const navigate = useNavigate();
  const gone = isGone(query.error);
  const loaded = query.data !== undefined;
  const start = query.data && blockTimes(query.data.values)?.start;
  const left = useRef(false);

  useEffect(() => {
    if (left.current || (!gone && !loaded)) return;
    left.current = true;
    if (gone) showMessageToast(copy.calendar.blockGone);
    const search = loaded ? { ...(start && { day: zonedWall(start, browserTimeZone()).day }), block: id } : {};
    void navigate({ to: calendarPath, search, replace: true });
  }, [gone, loaded, start, id, navigate]);

  if (loaded || gone || !query.error) return null;
  const title = copy.common.loadError(blockType.labels.title.one);
  return (
    <Page title={copy.app.nav.calendar} layout="collection">
      <LoadError title={title} error={query.error} onRetry={() => void query.refetch()} />
    </Page>
  );
}
