import {
  applicationType,
  applyListState,
  contactType,
  defaultListState,
  type EntityRecord,
  emptyEntityValues,
  type ListContext,
  type ListState,
  listFieldsOf,
  organizationType,
  resolveEntityType,
} from "@nextrole/shared";
import { expect, test } from "vitest";
import type { TableGroup } from "../components/DataTable";
import { boardColumns, movedCut } from "./board-columns";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [applied, interviewing, offer, kindA, kindB] = [uuid(1), uuid(2), uuid(3), uuid(4), uuid(5)];

const context: ListContext = { options: () => [], linked: () => [] };
const card = (n: number): EntityRecord => ({ id: uuid(100 + n), createdAt: "", updatedAt: "", archivedAt: null, values: emptyEntityValues(applicationType) });

const applications = resolveEntityType(applicationType, []);
const appFields = listFieldsOf(applications);
const stage = appFields.find((field) => field.key === "stage");
const organizations = resolveEntityType(organizationType, []);
const orgFields = listFieldsOf(organizations);
const kind = orgFields.find((field) => field.key === "kind");
if (!stage || !kind) throw new Error("No board field.");

const stageGroups: TableGroup<EntityRecord>[] = [
  { key: applied, label: "Applied", rows: [card(1)] },
  { key: interviewing, label: "Interviewing", rows: [] },
  { key: offer, label: "Offer", rows: [card(2)] },
  { key: null, label: "No Stage", rows: [] },
];

const kindGroups: TableGroup<EntityRecord>[] = [
  { key: kindA, label: "Agency", rows: [] },
  { key: kindB, label: "Employer", rows: [card(3)] },
  { key: null, label: "No Kind", rows: [] },
];

const today = "2024-02-01";

const pipeline = (patch: Partial<ListState>) => ({ ...defaultListState(applicationType), viewType: "kanban" as const, group: "stage", ...patch });
const byKind = (patch: Partial<ListState>) => ({ ...defaultListState(organizationType), viewType: "kanban" as const, group: "kind", ...patch });

const onStages = (patch: Partial<ListState>) => boardColumns(stageGroups, { type: applications, field: stage, state: pipeline(patch), context, today });
const onKinds = (patch: Partial<ListState>, groups = kindGroups) => boardColumns(groups, { type: organizations, field: kind, state: byKind(patch), context, today });
const marks = (board: ReturnType<typeof boardColumns>) => board.columns.map((column) => [column.label, column.hidden ?? null]);

test("with nothing hidden every column shows and none is counted", () => {
  const board = onStages({});
  expect(marks(board)).toEqual([
    ["Applied", null],
    ["Interviewing", null],
    ["Offer", null],
  ]);
  expect(board.hidden).toBe(0);
});

test("an unchecked column is marked picked, whether it has cards or not, and counted", () => {
  const board = onStages({ hiddenColumns: [applied, interviewing] });
  expect(marks(board)).toEqual([
    ["Applied", "picked"],
    ["Interviewing", "picked"],
    ["Offer", null],
  ]);
  expect(board.hidden).toBe(2);
});

test("an empty column is marked empty only while Hide Empty is on", () => {
  expect(marks(onKinds({ hideEmpty: true }))).toEqual([
    ["Agency", "empty"],
    ["Employer", null],
    ["No Kind", "empty"],
  ]);
  expect(onKinds({ hideEmpty: true }).hidden).toBe(2);
  expect(onKinds({}).hidden).toBe(0);
});

test("a column both unchecked and empty is counted once, as picked", () => {
  const board = onKinds({ hideEmpty: true, hiddenColumns: [kindA, "~none"] });
  expect(marks(board)).toEqual([
    ["Agency", "picked"],
    ["Employer", null],
    ["No Kind", "picked"],
  ]);
  expect(board.hidden).toBe(2);
});

test("a column a filter on the board field leaves out, and a required field's empty no-value column, are neither listed nor counted", () => {
  const filtered = onStages({ hideEmpty: true, filters: [{ field: "stage", type: "options", ids: [applied, interviewing] }] });
  expect(marks(filtered)).toEqual([
    ["Applied", null],
    ["Interviewing", "empty"],
  ]);
  expect(filtered.hidden).toBe(1);
});

test("only unchecked columns the board shows count as picked, and every column key stays in board order", () => {
  const board = onStages({ hiddenColumns: [offer, "~none", interviewing], filters: [{ field: "stage", type: "options", ids: [applied, interviewing] }] });
  expect(board.picked).toBe(1);
  expect(board.order).toEqual([applied, interviewing, offer, "~none"]);
  expect(onKinds({ hideEmpty: true, hiddenColumns: [kindB] }).picked).toBe(1);
});

test("a required field's no-value column with cards is listed and can be hidden", () => {
  const groups = stageGroups.map((group) => (group.key === null ? { ...group, rows: [card(9)] } : group));
  const board = boardColumns(groups, { type: applications, field: stage, state: pipeline({ hiddenColumns: ["~none"] }), context, today });
  expect(marks(board).at(-1)).toEqual(["No Stage", "picked"]);
  expect(board.columns.at(-1)?.droppable).toBe(false);
  expect(board.hidden).toBe(1);
});

test("cards left only in hidden columns still count as cards on the board", () => {
  const board = onStages({ hiddenColumns: [applied, offer] });
  expect(board.columns.some((column) => column.rows.length > 0)).toBe(true);
  expect(board.columns.filter((column) => !column.hidden).every((column) => column.rows.length === 0)).toBe(true);
});

test("over a cut, a column is empty only when its count is, whatever cards were sent", () => {
  const cut = stageGroups.map((group) => ({ ...group, rows: [], count: group.key === null ? 2 : group.key === offer ? 0 : 3 }));
  const board = boardColumns(cut, { type: applications, field: stage, state: pipeline({ hideEmpty: true }), context, today });
  expect(marks(board)).toEqual([
    ["Applied", null],
    ["Interviewing", null],
    ["Offer", "empty"],
    ["No Stage", null],
  ]);
});

const named = (n: number, name: string, at: string): EntityRecord => ({ ...card(n), values: { ...card(n).values, stage: at, name } });
const byName = (a: EntityRecord, b: EntityRecord) => String(a.values.name).localeCompare(String(b.values.name));
const stageOf = (record: EntityRecord) => (record.values.stage as string | null) ?? null;
const [ann, bea, cid, dee] = [named(1, "Ann", applied), named(2, "Bea", applied), named(3, "Cid", offer), named(4, "Dee", offer)];
const shown = (groups: readonly TableGroup<EntityRecord>[]) => groups.map((group) => [group.label, group.rows.map((row) => row.values.name), group.count]);
const moving = (record: EntityRecord, to: string) => new Map([[record.id, { ...record, values: { ...record.values, stage: to } }]]);

test("a moved card leaves its column at once and lands where the sort puts it among the cards shown, both counts moved", () => {
  const cut: TableGroup<EntityRecord>[] = [
    { key: applied, label: "Applied", rows: [ann, bea], count: 2 },
    { key: offer, label: "Offer", rows: [cid, dee], count: 2 },
  ];
  expect(shown(movedCut(cut, { moved: moving(bea, offer), keyOf: stageOf, order: byName, show: 5 }))).toEqual([
    ["Applied", ["Ann"], 1],
    ["Offer", ["Bea", "Cid", "Dee"], 3],
  ]);
  expect(movedCut(cut, { moved: new Map(), keyOf: stageOf, order: byName, show: 5 })).toBe(cut);
});

test("a card moved past the last card shown of a column holding more is counted but not drawn, and a full column drops its last card", () => {
  const cut: TableGroup<EntityRecord>[] = [
    { key: applied, label: "Applied", rows: [ann, dee], count: 2 },
    { key: offer, label: "Offer", rows: [bea, cid], count: 6 },
  ];
  expect(shown(movedCut(cut, { moved: moving(dee, offer), keyOf: stageOf, order: byName, show: 2 }))).toEqual([
    ["Applied", ["Ann"], 1],
    ["Offer", ["Bea", "Cid"], 7],
  ]);
  expect(shown(movedCut(cut, { moved: moving(ann, offer), keyOf: stageOf, order: byName, show: 2 }))).toEqual([
    ["Applied", ["Dee"], 1],
    ["Offer", ["Ann", "Bea"], 7],
  ]);
});

test("a board by a date: the Before and After columns take no drops and offer no New, a day column starts a new record on its day, and a date filter keeps the edges", () => {
  const contacts = resolveEntityType(contactType, []);
  const followUp = listFieldsOf(contacts).find((field) => field.key === "followUp");
  if (!followUp) throw new Error("No follow-up.");
  const state = { ...defaultListState(contactType), viewType: "kanban" as const, group: "followUp" };
  const groups = applyListState([], state, listFieldsOf(contacts), context, today).groups.map(({ color: _, ...group }) => group);
  const board = boardColumns(groups, { type: contacts, field: followUp, state, context, today });
  const ends = board.columns.filter((column) => !column.droppable);
  expect(ends.map((column) => column.key)).toEqual(["~before", "~after"]);
  expect(ends.some((column) => column.add)).toBe(false);
  expect(board.columns.find((column) => column.key === today)?.add?.search).toEqual({ followUp: today });

  const later = { ...state, filters: [{ field: "followUp", type: "date" as const, op: "after" as const, date: { days: 0 } }] };
  const filtered = boardColumns(groups, { type: contacts, field: followUp, state: later, context, today });
  expect(filtered.columns.map((column) => column.key)).toEqual(["~before", "2024-02-02", "2024-02-03", "2024-02-04", "~after"]);
});
