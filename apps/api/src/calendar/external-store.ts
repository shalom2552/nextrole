import {
  byText,
  copy,
  type DatedRange,
  datedBounds,
  dayMs,
  daysAfter,
  type ExternalCalendar,
  type ExternalCalendarEvent,
  externalCalendarNameMax,
  externalFutureDays,
  externalPastDays,
  isRecord,
  isUuid,
  normalizeExternalCalendarUrl,
  zonedDay,
} from "@nextrole/shared";
import { and, asc, eq, gt, gte, inArray, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { inBatches, rowParameters } from "../db/batches.js";
import type { Db } from "../db/database.js";
import { Refusal, refusingViolations } from "../errors.js";
import type { ExternalFetcher, ExternalFetchOptions } from "./external-fetch.js";
import { type ParsedExternalEvent, parseIcalFeed } from "./external-parse.js";
import { externalCalendarEvents, externalCalendars } from "./external-table.js";

export interface ExternalCalendarStore {
  list: () => Promise<ExternalCalendar[]>;
  add: (body: unknown) => Promise<ExternalCalendar>;
  update: (id: string, body: unknown) => Promise<ExternalCalendar>;
  remove: (id: string) => Promise<void>;
  syncOne: (id: string) => Promise<ExternalCalendar>;
  syncAll: (onError: (error: unknown) => void) => Promise<void>;
  busyInRange: (range: DatedRange) => Promise<ExternalCalendarEvent[]>;
}

const freshMs = 10 * 60_000;
const errors = copy.server.externalCalendar;
const urlConstraint = { external_calendars_url: new Refusal(409, errors.duplicateError, { url: errors.duplicateError }) };

type CalendarRow = typeof externalCalendars.$inferSelect;

function publicRow(row: CalendarRow): ExternalCalendar {
  return {
    id: row.id,
    name: row.name,
    source: row.source,
    host: row.host,
    lastFetchedAt: row.lastFetchedAt ? row.lastFetchedAt.toISOString() : null,
    lastSyncedAt: row.lastSyncedAt ? row.lastSyncedAt.toISOString() : null,
    lastError: row.lastError ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function windowAt(now: Date) {
  return {
    from: new Date(now.getTime() - externalPastDays * dayMs),
    to: new Date(now.getTime() + externalFutureDays * dayMs),
  };
}

function parseName(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") throw new Refusal(400, errors.nameTypeError, { name: errors.nameTypeError });
  const trimmed = raw.trim();
  if (trimmed.length > externalCalendarNameMax) {
    const message = errors.nameTooLongError(externalCalendarNameMax);
    throw new Refusal(400, message, { name: message });
  }
  return trimmed;
}

function assertId(id: string) {
  if (!isUuid(id)) throw new Refusal(404, errors.notFoundError);
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type StoredEvent = typeof externalCalendarEvents.$inferSelect;

const eventColumns = ["uid", "title", "startAt", "endAt", "allDay", "location", "description", "url"] as const;
const occurrenceKey = ({ uid, startAt }: ParsedExternalEvent) => `${uid}\0${startAt.getTime()}`;
const contentKey = (event: ParsedExternalEvent) => JSON.stringify(eventColumns.map((column) => event[column]));

function byKey<T>(rows: readonly T[], keyOf: (row: T) => string): Map<string, T[]> {
  const found = new Map<string, T[]>();
  for (const row of rows) {
    const same = found.get(keyOf(row));
    if (same) same.push(row);
    else found.set(keyOf(row), [row]);
  }
  return found;
}

function matchEvents(stored: readonly StoredEvent[], events: readonly ParsedExternalEvent[]) {
  const sameOccurrence = byKey(stored, occurrenceKey);
  const storedByUid = byKey(stored, ({ uid }) => uid);
  const eventsByUid = byKey(events, ({ uid }) => uid);
  return events.map((event) => {
    const alone = eventsByUid.get(event.uid)?.length === 1 && storedByUid.get(event.uid)?.length === 1;
    return { event, was: sameOccurrence.get(occurrenceKey(event))?.shift() ?? (alone ? storedByUid.get(event.uid)?.[0] : undefined) };
  });
}

async function writeEvents(tx: Tx, calendarId: string, events: readonly ParsedExternalEvent[], at: Date) {
  const stored = await tx.select().from(externalCalendarEvents).where(eq(externalCalendarEvents.calendarId, calendarId));
  const matched = matchEvents(stored, events);
  const kept = new Set(matched.map(({ was }) => was?.id));
  const gone = stored.filter(({ id }) => !kept.has(id)).map(({ id }) => id);
  await inBatches(gone, 1, async (batch) => {
    await tx.delete(externalCalendarEvents).where(inArray(externalCalendarEvents.id, batch));
  });
  const rowOf = (event: ParsedExternalEvent) => ({ ...event, calendarId, createdAt: at, updatedAt: at });
  const added = matched.flatMap(({ event, was }) => (was ? [] : [rowOf(event)]));
  await inBatches(added, rowParameters(externalCalendarEvents), async (batch) => {
    await tx.insert(externalCalendarEvents).values(batch);
  });
  const changed = matched.flatMap(({ event, was }) => (was && contentKey(was) !== contentKey(event) ? [{ ...rowOf(event), id: was.id, createdAt: was.createdAt }] : []));
  await inBatches(changed, rowParameters(externalCalendarEvents), async (batch) => {
    await tx
      .insert(externalCalendarEvents)
      .values(batch)
      .onConflictDoUpdate({
        target: externalCalendarEvents.id,
        set: {
          title: sql`excluded.title`,
          startAt: sql`excluded.start_at`,
          endAt: sql`excluded.end_at`,
          allDay: sql`excluded.all_day`,
          location: sql`excluded.location`,
          description: sql`excluded.description`,
          url: sql`excluded.url`,
          updatedAt: at,
        },
      });
  });
}

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function busyOrder(a: ExternalCalendarEvent, b: ExternalCalendarEvent): number {
  return (
    byText(a.day, b.day) ||
    Number(b.allDay) - Number(a.allDay) ||
    Date.parse(a.startAt) - Date.parse(b.startAt) ||
    Date.parse(a.endAt) - Date.parse(b.endAt) ||
    byText(a.title, b.title) ||
    byText(a.id, b.id)
  );
}

export function createExternalCalendarStore(db: Db, fetcher: ExternalFetcher, now: () => Date, onSkipped?: (host: string, events: number) => void): ExternalCalendarStore {
  const syncing = new Map<string, Promise<ExternalCalendar>>();

  async function rowOf(id: string): Promise<CalendarRow> {
    assertId(id);
    const [row] = await db.select().from(externalCalendars).where(eq(externalCalendars.id, id)).limit(1);
    if (!row) throw new Refusal(404, errors.notFoundError);
    return row;
  }

  async function read({ url, host }: Pick<CalendarRow, "url" | "host">, validators: ExternalFetchOptions = {}) {
    const fetched = await fetcher(url, validators);
    if (!fetched.ok) return { ok: false as const, message: fetched.message };
    const { etag, lastModified } = fetched;
    if (fetched.notModified) return { ok: true as const, etag, lastModified, name: null, events: null };
    try {
      const { name, events, skipped } = await parseIcalFeed(fetched.body, windowAt(now()));
      if (skipped > 0) onSkipped?.(host, skipped);
      return { ok: true as const, etag, lastModified, name, events };
    } catch {
      return { ok: false as const, message: errors.parseError };
    }
  }

  async function readNew(feed: Pick<CalendarRow, "url" | "host">, field: "url" | "name") {
    const result = await read(feed);
    if (!result.ok) throw new Refusal(400, result.message, { [field]: result.message });
    return result;
  }

  const syncedValues = ({ etag, lastModified }: { etag: string | null; lastModified: string | null }, at: Date) => ({
    etag,
    lastModified,
    lastFetchedAt: at,
    lastSyncedAt: at,
    lastError: null,
    updatedAt: at,
  });

  async function save(row: CalendarRow, target: SQL | undefined, values: Partial<CalendarRow>, events: readonly ParsedExternalEvent[] | null, at: Date): Promise<ExternalCalendar> {
    const saved = await refusingViolations(urlConstraint, () =>
      db.transaction(async (tx) => {
        const [updated] = await tx.update(externalCalendars).set(values).where(target).returning();
        if (updated && events) await writeEvents(tx, row.id, events, at);
        return updated;
      }),
    );
    return publicRow(saved ?? (await rowOf(row.id)));
  }

  async function sync(row: CalendarRow): Promise<ExternalCalendar> {
    const sameFeed = and(eq(externalCalendars.id, row.id), eq(externalCalendars.url, row.url));
    const syncedToday = row.lastSyncedAt !== null && utcDay(row.lastSyncedAt) === utcDay(now());
    const result = await read(row, syncedToday ? row : {});
    const at = now();
    if (!result.ok) return save(row, sameFeed, { lastFetchedAt: at, lastError: result.message, updatedAt: at }, null, at);
    return save(row, sameFeed, syncedValues(result, at), result.events, at);
  }

  function syncShared(row: CalendarRow): Promise<ExternalCalendar> {
    const key = `${row.id}\0${row.url}`;
    const running = syncing.get(key) ?? sync(row).finally(() => syncing.delete(key));
    syncing.set(key, running);
    return running;
  }

  return {
    async list() {
      const rows = await db.select().from(externalCalendars).orderBy(asc(externalCalendars.createdAt), asc(externalCalendars.id));
      return rows.map(publicRow);
    },

    async add(body) {
      if (!isRecord(body)) throw new Refusal(400, errors.bodyError);
      const checked = normalizeExternalCalendarUrl(typeof body.url === "string" ? body.url : "");
      if (!checked.ok) throw new Refusal(400, checked.message, { url: checked.message });
      const customName = parseName(body.name);

      const existing = await db.select({ id: externalCalendars.id }).from(externalCalendars).where(eq(externalCalendars.url, checked.url)).limit(1);
      if (existing.length > 0) throw new Refusal(409, errors.duplicateError, { url: errors.duplicateError });

      const { url, source, host } = checked;
      const result = await readNew(checked, "url");
      const at = now();
      const created = await refusingViolations(urlConstraint, () =>
        db.transaction(async (tx) => {
          const [row] = await tx
            .insert(externalCalendars)
            .values({ name: customName || result.name || source, url, source, host, ...syncedValues(result, at), createdAt: at })
            .returning();
          if (!row) throw new Error("failed to insert external calendar");
          await writeEvents(tx, row.id, result.events ?? [], at);
          return row;
        }),
      );
      return publicRow(created);
    },

    async update(id, body) {
      if (!isRecord(body)) throw new Refusal(400, errors.bodyError);
      const row = await rowOf(id);
      const customName = parseName(body.name);
      const newUrl = typeof body.url === "string" && body.url.trim().length > 0 ? body.url : null;

      if (newUrl === null && customName !== "") {
        const at = now();
        return save(row, eq(externalCalendars.id, id), { name: customName ?? row.name, updatedAt: at }, null, at);
      }

      const checked = normalizeExternalCalendarUrl(newUrl ?? row.url);
      if (!checked.ok) throw new Refusal(400, checked.message, { url: checked.message });
      const { url, source, host } = checked;
      const result = await readNew(checked, newUrl === null ? "name" : "url");
      const at = now();
      const feedName = result.name || source;
      const name = customName === undefined ? (url === row.url ? row.name : feedName) : customName || feedName;
      return save(row, eq(externalCalendars.id, id), { name, url, source, host, ...syncedValues(result, at) }, result.events, at);
    },

    async remove(id) {
      assertId(id);
      const removed = await db.delete(externalCalendars).where(eq(externalCalendars.id, id)).returning({ id: externalCalendars.id });
      if (removed.length === 0) throw new Refusal(404, errors.notFoundError);
    },

    syncOne: async (id) => syncShared(await rowOf(id)),

    async syncAll(onError) {
      const rows = await db
        .select()
        .from(externalCalendars)
        .where(or(isNull(externalCalendars.lastFetchedAt), lt(externalCalendars.lastFetchedAt, new Date(now().getTime() - freshMs))));
      await Promise.all(rows.map((row) => syncShared(row).catch(onError)));
    },

    async busyInRange(range) {
      const bounds = datedBounds(range);
      const start = new Date(bounds.start);
      const end = new Date(bounds.end);
      const fromUtc = new Date(`${range.from}T00:00:00.000Z`);
      const toUtc = new Date(`${daysAfter(range.to, 1)}T00:00:00.000Z`);

      const rows = await db
        .select({
          id: externalCalendarEvents.id,
          calendarId: externalCalendarEvents.calendarId,
          calendarName: externalCalendars.name,
          title: externalCalendarEvents.title,
          startAt: externalCalendarEvents.startAt,
          endAt: externalCalendarEvents.endAt,
          allDay: externalCalendarEvents.allDay,
          location: externalCalendarEvents.location,
          description: externalCalendarEvents.description,
          url: externalCalendarEvents.url,
        })
        .from(externalCalendarEvents)
        .innerJoin(externalCalendars, eq(externalCalendars.id, externalCalendarEvents.calendarId))
        .where(
          or(
            and(eq(externalCalendarEvents.allDay, false), lt(externalCalendarEvents.startAt, end), or(gt(externalCalendarEvents.endAt, start), gte(externalCalendarEvents.startAt, start))),
            and(eq(externalCalendarEvents.allDay, true), lt(externalCalendarEvents.startAt, toUtc), gt(externalCalendarEvents.endAt, fromUtc)),
          ),
        );

      const items: ExternalCalendarEvent[] = [];
      for (const row of rows) {
        if (!row.allDay) {
          let day = zonedDay(row.startAt, range.timeZone);
          if (day < range.from) day = range.from;
          if (day > range.to) continue;
          items.push({
            id: row.id,
            calendarId: row.calendarId,
            calendarName: row.calendarName,
            title: row.title,
            day,
            startAt: row.startAt.toISOString(),
            endAt: row.endAt.toISOString(),
            allDay: false,
            location: row.location ?? null,
            description: row.description ?? null,
            url: row.url ?? null,
          });
          continue;
        }
        let startDay = utcDay(row.startAt);
        if (startDay < range.from) startDay = range.from;
        let endDay = daysAfter(utcDay(row.endAt), -1);
        if (endDay > range.to) endDay = range.to;
        for (let day = startDay; day <= endDay; day = daysAfter(day, 1)) {
          items.push({
            id: `${row.id}:${day}`,
            calendarId: row.calendarId,
            calendarName: row.calendarName,
            title: row.title,
            day,
            startAt: row.startAt.toISOString(),
            endAt: row.endAt.toISOString(),
            allDay: true,
            location: row.location ?? null,
            description: row.description ?? null,
            url: row.url ?? null,
          });
        }
      }
      return items.sort(busyOrder);
    },
  };
}
