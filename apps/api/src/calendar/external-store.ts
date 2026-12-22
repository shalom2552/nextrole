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
  isRecord,
  isUuid,
  normalizeExternalCalendarUrl,
  zonedDay,
} from "@nextrole/shared";
import { and, asc, eq, gt, lt, or } from "drizzle-orm";
import { inBatches, rowParameters } from "../db/batches.js";
import type { Db } from "../db/database.js";
import { Refusal, refusingViolations } from "../errors.js";
import type { ExternalFetcher } from "./external-fetch.js";
import { type ParsedExternalEvent, parseIcalFeed } from "./external-parse.js";
import { externalCalendarEvents, externalCalendars } from "./external-table.js";

export interface ExternalCalendarStore {
  list: () => Promise<ExternalCalendar[]>;
  add: (body: unknown) => Promise<ExternalCalendar>;
  update: (id: string, body: unknown) => Promise<ExternalCalendar>;
  remove: (id: string) => Promise<void>;
  syncOne: (id: string) => Promise<ExternalCalendar>;
  syncAll: () => Promise<void>;
  busyInRange: (range: DatedRange) => Promise<ExternalCalendarEvent[]>;
}

const pastWindowDays = 60;
const futureWindowDays = 180;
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
    from: new Date(now.getTime() - pastWindowDays * dayMs),
    to: new Date(now.getTime() + futureWindowDays * dayMs),
  };
}

function parseName(raw: unknown): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw !== "string") throw new Refusal(400, errors.nameTypeError, { name: errors.nameTypeError });
  const trimmed = raw.trim();
  if (trimmed.length === 0) return undefined;
  if (trimmed.length > externalCalendarNameMax) {
    const message = errors.nameTooLongError(externalCalendarNameMax);
    throw new Refusal(400, message, { name: message });
  }
  return trimmed;
}

function assertId(id: string) {
  if (!isUuid(id)) throw new Refusal(404, errors.notFoundError);
}

async function replaceEvents(tx: Parameters<Parameters<Db["transaction"]>[0]>[0], calendarId: string, events: readonly ParsedExternalEvent[], at: Date) {
  await tx.delete(externalCalendarEvents).where(eq(externalCalendarEvents.calendarId, calendarId));
  if (events.length === 0) return;
  const rows = events.map((event) => ({
    calendarId,
    uid: event.uid,
    title: event.title,
    startAt: event.startAt,
    endAt: event.endAt,
    allDay: event.allDay,
    location: event.location,
    description: event.description,
    url: event.url,
    createdAt: at,
    updatedAt: at,
  }));
  await inBatches(rows, rowParameters(externalCalendarEvents), async (batch) => {
    await tx.insert(externalCalendarEvents).values(batch);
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

export function createExternalCalendarStore(db: Db, fetcher: ExternalFetcher, now: () => Date): ExternalCalendarStore {
  async function fetchAndParse(url: string, etag?: string | null, lastModified?: string | null) {
    const fetched = await fetcher(url, { etag, lastModified });
    if (!fetched.ok) return { ok: false as const, message: fetched.message };
    if (fetched.notModified) return { ok: true as const, notModified: true as const, etag: fetched.etag, lastModified: fetched.lastModified };
    try {
      const parsed = parseIcalFeed(fetched.body, windowAt(now()));
      return { ok: true as const, notModified: false as const, parsed, etag: fetched.etag, lastModified: fetched.lastModified };
    } catch {
      return { ok: false as const, message: errors.parseError };
    }
  }

  return {
    async list() {
      const rows = await db.select().from(externalCalendars).orderBy(asc(externalCalendars.createdAt), asc(externalCalendars.id));
      return rows.map(publicRow);
    },

    async add(body) {
      if (!isRecord(body)) throw new Refusal(400, errors.bodyError);
      const rawUrl = typeof body.url === "string" ? body.url : "";
      const checked = normalizeExternalCalendarUrl(rawUrl);
      if (!checked.ok) throw new Refusal(400, checked.message, { url: checked.message });
      const customName = parseName(body.name);

      const existing = await db.select({ id: externalCalendars.id }).from(externalCalendars).where(eq(externalCalendars.url, checked.url)).limit(1);
      if (existing.length > 0) throw new Refusal(409, errors.duplicateError, { url: errors.duplicateError });

      const result = await fetchAndParse(checked.url);
      if (!result.ok) throw new Refusal(400, result.message, { url: result.message });
      const parsed = result.notModified ? { name: null, events: [] } : result.parsed;
      const at = now();
      const name = customName ?? parsed.name ?? checked.source;

      const created = await refusingViolations(urlConstraint, () =>
        db.transaction(async (tx) => {
          const [row] = await tx
            .insert(externalCalendars)
            .values({
              name,
              url: checked.url,
              source: checked.source,
              host: checked.host,
              etag: result.etag,
              lastModified: result.lastModified,
              lastFetchedAt: at,
              lastSyncedAt: at,
              lastError: null,
              createdAt: at,
              updatedAt: at,
            })
            .returning();
          if (!row) throw new Error("failed to insert external calendar");
          await replaceEvents(tx, row.id, parsed.events, at);
          return row;
        }),
      );
      return publicRow(created);
    },

    async update(id, body) {
      assertId(id);
      if (!isRecord(body)) throw new Refusal(400, errors.bodyError);
      const [existing] = await db.select().from(externalCalendars).where(eq(externalCalendars.id, id)).limit(1);
      if (!existing) throw new Refusal(404, errors.notFoundError);

      const hasUrl = typeof body.url === "string" && body.url.trim().length > 0;
      const customName = parseName(body.name);

      if (!hasUrl) {
        const at = now();
        const nextName = customName ?? existing.name;
        const [updated] = await db.update(externalCalendars).set({ name: nextName, updatedAt: at }).where(eq(externalCalendars.id, id)).returning();
        if (!updated) throw new Refusal(404, errors.notFoundError);
        return publicRow(updated);
      }

      const checked = normalizeExternalCalendarUrl(body.url as string);
      if (!checked.ok) throw new Refusal(400, checked.message, { url: checked.message });
      const result = await fetchAndParse(checked.url);
      if (!result.ok) throw new Refusal(400, result.message, { url: result.message });
      const parsed = result.notModified ? { name: null, events: [] } : result.parsed;
      const at = now();
      const nextName = customName ?? (checked.url !== existing.url && parsed.name ? parsed.name : existing.name);

      const updated = await refusingViolations(urlConstraint, () =>
        db.transaction(async (tx) => {
          const [row] = await tx
            .update(externalCalendars)
            .set({
              name: nextName,
              url: checked.url,
              source: checked.source,
              host: checked.host,
              etag: result.etag,
              lastModified: result.lastModified,
              lastFetchedAt: at,
              lastSyncedAt: at,
              lastError: null,
              updatedAt: at,
            })
            .where(eq(externalCalendars.id, id))
            .returning();
          if (!row) throw new Refusal(404, errors.notFoundError);
          await replaceEvents(tx, row.id, parsed.events, at);
          return row;
        }),
      );
      return publicRow(updated);
    },

    async remove(id) {
      assertId(id);
      const removed = await db.delete(externalCalendars).where(eq(externalCalendars.id, id)).returning({ id: externalCalendars.id });
      if (removed.length === 0) throw new Refusal(404, errors.notFoundError);
    },

    async syncOne(id) {
      assertId(id);
      const [existing] = await db.select().from(externalCalendars).where(eq(externalCalendars.id, id)).limit(1);
      if (!existing) throw new Refusal(404, errors.notFoundError);

      const result = await fetchAndParse(existing.url, existing.etag, existing.lastModified);
      const at = now();

      if (!result.ok) {
        const [failed] = await db.update(externalCalendars).set({ lastFetchedAt: at, lastError: result.message, updatedAt: at }).where(eq(externalCalendars.id, id)).returning();
        if (!failed) throw new Refusal(404, errors.notFoundError);
        return publicRow(failed);
      }

      if (result.notModified) {
        const [unchanged] = await db
          .update(externalCalendars)
          .set({ etag: result.etag, lastModified: result.lastModified, lastFetchedAt: at, lastSyncedAt: at, lastError: null, updatedAt: at })
          .where(eq(externalCalendars.id, id))
          .returning();
        if (!unchanged) throw new Refusal(404, errors.notFoundError);
        return publicRow(unchanged);
      }

      const synced = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(externalCalendars)
          .set({ etag: result.etag, lastModified: result.lastModified, lastFetchedAt: at, lastSyncedAt: at, lastError: null, updatedAt: at })
          .where(eq(externalCalendars.id, id))
          .returning();
        if (!row) throw new Refusal(404, errors.notFoundError);
        await replaceEvents(tx, row.id, result.parsed.events, at);
        return row;
      });
      return publicRow(synced);
    },

    async syncAll() {
      const rows = await db.select({ id: externalCalendars.id }).from(externalCalendars);
      await Promise.allSettled(rows.map(({ id }) => this.syncOne(id)));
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
            and(eq(externalCalendarEvents.allDay, false), lt(externalCalendarEvents.startAt, end), gt(externalCalendarEvents.endAt, start)),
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
