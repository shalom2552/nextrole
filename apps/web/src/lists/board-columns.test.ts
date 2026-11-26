import {
  applicationType,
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
import { boardColumns } from "./board-columns";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [applied, interviewing, offer, kindA, kindB] = [uuid(1), uuid(2), uuid(3), uuid(4), uuid(5)];

const context: ListContext = { options: () => [], linked: () => [] };
const card = (n: number): EntityRecord => ({ id: uuid(100 + n), createdAt: "", updatedAt: "", values: emptyEntityValues(applicationType) });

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
