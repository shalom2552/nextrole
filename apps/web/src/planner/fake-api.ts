import {
  blockType,
  byText,
  changeLabel,
  copy,
  dayOf,
  detachedPart,
  type EntityRecord,
  emptyEntityValues,
  hasRoutineOwn,
  isRecord,
  isTimeZone,
  parseRoutineCreate,
  parseRoutinePatch,
  type RoutineBlock,
  routineEnd,
  routineOf,
  routinePartSync,
  routinePath,
  routineStart,
  routineStatus,
  routineWrite,
  seriesShapeOf,
} from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { testRecord } from "../entities/fake-api";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

interface World {
  records: Record<string, EntityRecord[]>;
  writes: { method: string; url: string; body: unknown }[];
}

const { keys } = seriesShapeOf(blockType);
const thing = copy.terms.routineBlock;
const words = copy.server.routine;

const refused = (message: string, status: number, errors?: Partial<Record<string, string>>) => Response.json({ message, ...(errors && { errors }) }, { status });

function zoneOf(value: unknown): string | Response {
  if (value === undefined) return refused(copy.server.noTimeZoneError, 400);
  return typeof value === "string" && isTimeZone(value) ? value : refused(copy.server.fields.timeZoneError(String(value)), 400);
}

function keptPart(record: EntityRecord, shared: Pick<RoutineBlock, "remind" | "notes">): EntityRecord[] {
  return record.values[keys.skipped] !== true && hasRoutineOwn(record.values) ? [{ ...record, values: { ...record.values, ...detachedPart(record.values, shared) } }] : [];
}

export function fakeRoutineApi(world: World, fallback: Fetch): { fetch: Mock<Fetch> } {
  let next = 900;
  let change = 1;
  const changed = (label: string) => ({ id: `routine-change-${change++}`, label });
  const blocks = () => world.records[blockType.slug] ?? [];
  const put = (records: EntityRecord[]) => {
    world.records[blockType.slug] = records;
  };
  const create = (values: EntityRecord["values"]) => {
    const record = testRecord(next++, { ...emptyEntityValues(blockType), ...values });
    put([...blocks(), record]);
    return record;
  };

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const [path = "", query = ""] = url.split("?");
    if (path !== routinePath && !path.startsWith(`${routinePath}/`)) return fallback(url, init);
    const method = init?.method ?? "GET";
    const body: unknown = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (method !== "GET") world.writes.push({ method, url, body });
    const sent = isRecord(body) ? body : {};
    const asked = new URLSearchParams(query).get("timeZone") ?? undefined;

    if (path === routinePath && method === "GET") {
      const timeZone = zoneOf(asked);
      if (timeZone instanceof Response) return timeZone;
      return Response.json(
        blocks()
          .filter((record) => routineStatus(record.values) === "live")
          .map((record) => routineOf(record, timeZone))
          .toSorted((a, b) => byText(a.start, b.start) || a.name.localeCompare(b.name) || byText(a.id, b.id)),
      );
    }
    if (path === routinePath && method === "POST") {
      const parsed = parseRoutineCreate(sent.values);
      if (!parsed.ok) return refused(parsed.message, 400, parsed.errors);
      const timeZone = zoneOf(sent.timeZone);
      if (timeZone instanceof Response) return timeZone;
      const { name, color, remind, notes } = parsed.value;
      const record = create({ name, color, remind, notes, ...routineStart(parsed.value, dayOf(new Date(), timeZone), timeZone), [keys.routine]: true });
      return Response.json({ data: routineOf(record, timeZone), change: changed(changeLabel.added(thing, name)) });
    }
    const parsed = method === "PATCH" ? parseRoutinePatch(sent.values) : null;
    if (parsed && !parsed.ok) return refused(parsed.message, 400, parsed.errors);
    const timeZone = zoneOf(method === "PATCH" ? sent.timeZone : asked);
    if (timeZone instanceof Response) return timeZone;
    const today = dayOf(new Date(), timeZone);
    const found = blocks().find((record) => record.id === path.slice(routinePath.length + 1));
    const status = found && routineStatus(found.values);
    if (!found || !status) return refused(words.goneError, 404);
    if (status === "ended") return refused(words.endedError, 409);
    const was = routineOf(found, timeZone);
    if (parsed) {
      const write = routineWrite(found, parsed.value, today, timeZone);
      if (write.kind === "refused") return refused(write.message, 400);
      if (write.kind === "none") return Response.json({ data: was, change: null });
      if (write.kind === "split") {
        const ended = create(write.ended);
        put(blocks().map((record) => (record.values[keys.link] === found.id && String(record.values[keys.day]) < today ? { ...record, values: { ...record.values, [keys.link]: ended.id } } : record)));
      }
      const updated = { ...found, values: { ...found.values, ...write.live } };
      const block = routineOf(updated, timeZone);
      put(
        blocks().flatMap((record) => {
          if (record.id === found.id) return [updated];
          if (record.values[keys.link] !== found.id || record.values[keys.skipped] === true || String(record.values[keys.day]) < today) return [record];
          const synced = routinePartSync(was, block, String(record.values[keys.day]), timeZone);
          if (synced === "detach") return keptPart(record, { remind: block.remind, notes: was.notes });
          return [synced ? { ...record, values: { ...record.values, ...synced } } : record];
        }),
      );
      return Response.json({ data: block, change: changed(changeLabel.routineChanged(was, block)) });
    }
    const ending = routineEnd(found, today, timeZone);
    if (ending.kind === "delete")
      put(
        blocks().flatMap((record) => {
          if (record.id === found.id) return [];
          if (record.values[keys.link] !== found.id) return [record];
          return keptPart(record, was);
        }),
      );
    else
      put(
        blocks().flatMap((record) => {
          if (record.id === found.id) return [{ ...record, values: { ...record.values, start: ending.start } }];
          return record.values[keys.link] === found.id && String(record.values[keys.day]) >= today ? keptPart(record, was) : [record];
        }),
      );
    return Response.json({ data: null, change: changed(changeLabel.deleted(thing, was.name)) });
  });
  return { fetch };
}
