import {
  copy,
  type EntityRecord,
  type EntityType,
  type EntityValues,
  type FollowUp,
  type FollowUpWritten,
  followUpField,
  followUpsPath,
  interactionLogged,
  interactionType,
  type NoticeState,
  type RecentInteractions,
  type RecordRef,
  recordKey,
  type WaitingCut,
  type WaitingRow,
  type WaitingRows,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, useQuery, useQueryClient } from "@tanstack/react-query";
import { putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { sectionRead } from "../api/query-client";
import { entitiesKey } from "../api/keys";
import { type Created, cacheRecord, typeOfSlug, useKeepFollowUps } from "../entities/api";
import { losesTimeOrNote } from "../entities/fields/kinds";
import { useQueryRefetchedAtNext } from "../entities/use-refetch-when-due";
import { useUndoableMutation } from "../undo/undo";
import { leavingWrite, settleRow, useLeftOut } from "../api/leaving-rows";

const timelineKey = (slug: string, id: string) => [...entitiesKey, slug, id, "interactions"];

const at = (record: EntityRecord) => String(record.values.occurredAt ?? "");

export const newestFirst = (a: EntityRecord, b: EntityRecord) => at(b).localeCompare(at(a)) || (a.id < b.id ? -1 : 1);

export const timelineQuery = (of: EntityType, id: string) => ({
  queryKey: timelineKey(of.slug, id),
  queryFn: () => apiRequest<EntityRecord[]>(`/api/entities/${of.slug}/${id}/interactions`),
  ...sectionRead,
});

export function useTimeline(of: EntityType, id: string) {
  return useQuery(timelineQuery(of, id));
}

export const recentInteractionsPath = "/api/interactions/recent";

const recentKey = [...entitiesKey, interactionType.slug, "recent"];

export function useRecentInteractions() {
  return useQueryRefetchedAtNext<RecentInteractions>(recentKey, recentInteractionsPath);
}

export const waitingPath = "/api/waiting";

const waitingKey = [...entitiesKey, "waiting"];

const leavingKey = (state: NoticeState, row: Pick<WaitingRow, "record">) => `${state}/${recordKey(row.record)}`;

function withoutLeaving(data: WaitingRows, keys: ReadonlySet<string>): WaitingRows {
  const kept = <Row extends WaitingRow>(state: NoticeState, { rows, total }: WaitingCut<Row>): WaitingCut<Row> => {
    const left = rows.filter((row) => !keys.has(leavingKey(state, row)));
    return { rows: left, total: total - (rows.length - left.length) };
  };
  const { followUpDue, waitingOnMe, quiet } = data.states;
  return { ...data, states: { followUpDue: kept("followUpDue", followUpDue), waitingOnMe: kept("waitingOnMe", waitingOnMe), quiet: kept("quiet", quiet) } };
}

export function useWaitingRows() {
  return useQueryRefetchedAtNext<WaitingRows>(waitingKey, waitingPath, { select: useLeftOut(withoutLeaving) });
}

function dropWaitingRow(queryClient: QueryClient, state: NoticeState, row: WaitingRow) {
  queryClient.setQueryData<WaitingRows>(waitingKey, (data) => {
    const cut = data?.states[state];
    if (!data || !cut) return data;
    const rows = cut.rows.filter((one) => recordKey(one.record) !== recordKey(row.record));
    if (rows.length === cut.rows.length) return data;
    return { ...data, states: { ...data.states, [state]: { rows, total: cut.total - 1 } } };
  });
}

interface RowLeaving {
  state: NoticeState;
  row: WaitingRow;
}

const rowWrite = <Answer>(queryClient: QueryClient, { state, row }: RowLeaving, leaves: boolean, write: () => Promise<Answer>): Promise<Answer> =>
  leavingWrite(queryClient, { key: leavingKey(state, row), read: waitingKey, leaves }, write);

function hasLeft(queryClient: QueryClient, { state, row }: RowLeaving) {
  dropWaitingRow(queryClient, state, row);
  settleRow(queryClient, leavingKey(state, row));
}

interface WaitingFollowUp {
  row: WaitingRow;
  followUp: FollowUp | null;
}

const leavesState = (state: NoticeState, followUp: FollowUp | null) => state !== "followUpDue" || followUp === null || Date.parse(followUp.at) > Date.now();

const offersUndo = ({ row, followUp }: WaitingFollowUp) => followUp === null || losesTimeOrNote(row.followUp, followUp);

export function useWaitingFollowUp(state: NoticeState) {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: ({ row, followUp }: WaitingFollowUp) =>
      rowWrite(queryClient, { state, row }, leavesState(state, followUp), () =>
        apiRequest<Written<FollowUpWritten[]>>(followUpsPath, { method: "PATCH", body: { records: row.records, [followUpField.key]: followUp } }),
      ),
    undoable: offersUndo,
    toastLabel: (set) => (offersUndo(set) ? undefined : null),
    cache: (client, written, { row, followUp }) => {
      for (const { type, record } of written) cacheRecord(client, typeOfSlug(type), record, { [followUpField.key]: followUp });
      if (leavesState(state, followUp)) hasLeft(client, { state, row });
    },
    refetch: [entitiesKey],
  });
}

const links = interactionType.fields.flatMap((field) => (field.kind === "relation" && field.several && field.target ? [{ key: field.key, target: field.target }] : []));

const linkedTimelines = (record: EntityRecord) =>
  links.flatMap(({ key, target }) => {
    const ids = record.values[key];
    return Array.isArray(ids) ? ids.map((id) => timelineKey(target, String(id))) : [];
  });

export function linkingAll(records: readonly RecordRef<string>[]): EntityValues {
  return Object.fromEntries(
    links.flatMap(({ key, target }) => {
      const ids = records.filter((record) => record.type === target).map((record) => record.id);
      return ids.length > 0 ? [[key, ids]] : [];
    }),
  );
}

interface InteractionLog {
  values: EntityValues;
  leaves?: RowLeaving;
}

export function useLogInteraction() {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: ({ values, leaves }: InteractionLog) => {
      const post = () => apiRequest<Created>(`/api/entities/${interactionType.slug}`, { method: "POST", body: values });
      return leaves ? rowWrite(queryClient, leaves, true, post) : post();
    },
    undoable: true,
    toastLabel: (_, record) => interactionLogged(record),
    errorToast: copy.records.interactions.logError,
    cache: (client, record, { leaves }) => {
      cacheRecord(client, interactionType, record);
      for (const key of linkedTimelines(record)) putRow(client, key, record, newestFirst);
      if (leaves) hasLeft(client, leaves);
    },
    refetch: [entitiesKey],
    offer: useKeepFollowUps(),
  });
}
