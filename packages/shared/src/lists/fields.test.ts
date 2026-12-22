import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { contactType } from "../entities/contacts.js";
import { organizationType } from "../entities/organizations.js";
import { type CustomFieldDefinition, type CustomFieldSettings, resolveEntityType } from "../fields/custom-fields.js";
import { type WaitingState, waitingStates } from "../fixed-lists.js";
import { applicationType } from "../entities/applications.js";
import { interactionType } from "../entities/interactions.js";
import { taskType } from "../entities/tasks.js";
import { applyListState, resolveListState } from "./apply.js";
import { boardFields, boardGroup, calendarField, calendarFields, canBeBoard, canBeCalendar, isTimedCalendarField, listFieldsOf, openingSort, relevanceKey } from "./fields.js";
import { moveDateValue } from "./kinds.js";
import { defaultListState } from "./state.js";

const today = "2024-02-01";

const custom = (id: string, settings: CustomFieldSettings): CustomFieldDefinition => ({
  id,
  entityType: "organizations",
  label: id,
  position: 0,
  showInTable: false,
  showOnCards: false,
  showOnCalendar: false,
  ...settings,
});

const fieldsOf = (definitions: CustomFieldDefinition[]) => Object.fromEntries(listFieldsOf(resolveEntityType(organizationType, definitions)).map((field) => [field.key, field]));

test("richText and multiOption are unsortable", () => {
  const fields = fieldsOf([custom("tags", { kind: "list", list: "locations", several: true })]);
  expect(fields.notes?.sortKey).toBeNull();
  expect(fields.tags?.sortKey).toBeNull();
  expect(fields.kind?.sortKey).not.toBeNull();
});

test("a relation sorts only when it holds one record", () => {
  const fields = fieldsOf([custom("one", { kind: "relation", target: "contacts", several: false }), custom("many", { kind: "relation", target: "contacts", several: true })]);
  expect(fields.one?.sortKey).not.toBeNull();
  expect(fields.many?.sortKey).toBeNull();
});

test("only searchable fields get text", () => {
  const fields = fieldsOf([custom("score", { kind: "number", min: null, max: null }), custom("site", { kind: "url" })]);
  expect(fields.name?.text).not.toBeNull();
  expect(fields.kind?.text).toBeNull();
  expect(fields.location?.text).not.toBeNull();
  expect(fields.site?.text).not.toBeNull();
  expect(fields.score?.text).toBeNull();
});

test("the title field is marked and rich text has no column", () => {
  const fields = listFieldsOf(resolveEntityType(contactType, []));
  expect(fields.filter((field) => field.title).map((field) => field.key)).toEqual(["name"]);
  expect(fields.filter((field) => !field.column).map((field) => field.key)).toEqual(["notes", "updatedAt", "relevance"]);
});

test("Last Contact of Contacts and Applications is a column the list sorts and filters by date", () => {
  for (const type of [contactType, applicationType]) {
    const lastContact = listFieldsOf(resolveEntityType(type, [])).find((field) => field.key === "lastContact");
    expect([lastContact?.column, lastContact?.filter]).toEqual([true, "date"]);
    const record = (at: string | null) => ({ id: "r", createdAt: "", updatedAt: "", archivedAt: null, values: { lastContact: at } });
    const key = (at: string | null) => lastContact?.sortKey?.(record(at), { options: () => [], linked: () => [] });
    expect(key("2026-11-17T10:00:00.000Z")).toBeGreaterThan(key("2026-11-16T10:00:00.000Z") as number);
    expect(key(null)).toBeNull();
  }
});

test("Contacts sort by Last Contact, either way, those never contacted last", () => {
  const fields = listFieldsOf(resolveEntityType(contactType, []));
  const contact = (name: string, lastContact: string | null) => ({ id: name, createdAt: "", updatedAt: "", archivedAt: null, values: { name, lastContact } });
  const records = [contact("Ada", "2026-11-10T09:00:00.000Z"), contact("Ben", null), contact("Cy", "2026-11-17T09:00:00.000Z"), contact("Dee", "2026-11-01T09:00:00.000Z")];
  const sorted = (direction: "asc" | "desc") =>
    applyListState(records, { ...defaultListState(contactType), sort: { field: "lastContact", direction } }, fields, { options: () => [], linked: () => [] }, today).records.map((record) => record.id);

  expect(sorted("desc")).toEqual(["Cy", "Ada", "Dee", "Ben"]);
  expect(sorted("asc")).toEqual(["Dee", "Ada", "Cy", "Ben"]);
});

test("every list can sort, filter and group by when a record was last updated; it is no column", () => {
  const updated = fieldsOf([]).updatedAt;
  expect(updated?.label).toBe(copy.lists.state.updated);
  expect(updated?.field).toBeNull();
  expect([updated?.column, updated?.filter, updated?.text]).toEqual([false, "date", null]);
  expect(updated?.grouping?.byTime).toBe(true);
  const record = (updatedAt: string) => ({ id: "r", createdAt: "", updatedAt, archivedAt: null, values: {} });
  const key = (updatedAt: string) => updated?.sortKey?.(record(updatedAt), { options: () => [], linked: () => [] }) as number;
  expect(key("2026-11-17T10:00:00Z")).toBeGreaterThan(key("2026-11-16T10:00:00Z"));
});

test("a list falls back to the order it opens on: Applications and Contacts to Relevance, others to the title", () => {
  const applications = listFieldsOf(resolveEntityType(applicationType, []));
  expect(openingSort(applications)).toEqual({ field: relevanceKey, direction: "asc" });
  expect(openingSort(listFieldsOf(resolveEntityType(contactType, [])))).toEqual({ field: relevanceKey, direction: "asc" });
  expect(openingSort(listFieldsOf(resolveEntityType(organizationType, [])))).toEqual({ field: "name", direction: "asc" });
  const state = { ...defaultListState(applicationType), sort: { field: "gone", direction: "asc" as const } };
  expect(resolveListState(state, applications, { options: () => [], linked: () => [] }, today).sort).toEqual({ field: relevanceKey, direction: "asc" });
});

test("a board can group by single selects and checkboxes only", () => {
  const fields = listFieldsOf(
    resolveEntityType(organizationType, [
      custom("tags", { kind: "list", list: "locations", several: true }),
      custom("pick", { kind: "list", list: "locations", several: false }),
      custom("remote", { kind: "checkbox" }),
      custom("score", { kind: "number", min: null, max: null }),
      custom("contact", { kind: "relation", target: "contacts", several: false }),
    ]),
  );
  expect(boardFields(fields).map((field) => field.key)).toEqual(["kind", "location", "pick", "remote"]);
});

test("a fixed list is a board field only where its type names it as the board, and a drop writes the column's value", () => {
  const tasks = boardFields(listFieldsOf(resolveEntityType(taskType, [])));
  expect(tasks.map((field) => field.key)).toEqual(["day", "state"]);
  expect(tasks[1]?.grouping?.dropValue?.("done", null, { options: () => [], linked: () => [] })).toBe("done");
  expect(boardFields(listFieldsOf(resolveEntityType(interactionType, []))).map((field) => field.key)).toEqual(["occurredAt", "medium"]);
  expect(boardFields(listFieldsOf(tracked)).some((field) => field.key === "waiting")).toBe(false);
});

test("a list can be a board only with a field to make its columns", () => {
  const contacts = listFieldsOf(resolveEntityType(contactType, []));
  expect(canBeBoard(contacts)).toBe(true);
  expect(canBeBoard(contacts.filter((field) => !field.grouping))).toBe(false);
});

test("Applications open their board on Stage and Tasks on Status; other types mark no board default", () => {
  const marked = (fields: ReturnType<typeof listFieldsOf>) => fields.filter((field) => field.boardDefault).map((field) => field.key);
  expect(marked(listFieldsOf(resolveEntityType(applicationType, [])))).toEqual(["stage"]);
  expect(marked(listFieldsOf(resolveEntityType(taskType, [])))).toEqual(["state"]);
  expect(marked(listFieldsOf(resolveEntityType(organizationType, [])))).toEqual([]);
});

test("a list can be a calendar only with a date, follow-up or reminder field, never virtual updatedAt", () => {
  const orgs = listFieldsOf(resolveEntityType(organizationType, []));
  expect(canBeCalendar(orgs)).toBe(false);
  expect(calendarFields(orgs)).toEqual([]);
  expect(calendarField(orgs, null)).toBeNull();

  const orgsWithDate = listFieldsOf(resolveEntityType(organizationType, [custom("founded", { kind: "date", time: false })]));
  expect(canBeCalendar(orgsWithDate)).toBe(true);
  expect(calendarFields(orgsWithDate).map((field) => field.key)).toEqual(["founded"]);
  expect(calendarField(orgsWithDate, null)).toBe("founded");

  const apps = listFieldsOf(resolveEntityType(applicationType, [{ ...custom("deadline", { kind: "date", time: false }), entityType: "applications" }]));
  expect(calendarFields(apps).map((field) => field.key)).toEqual(["applied", "lastContact", "followUp", "deadline"]);
  expect(calendarField(apps, null)).toBe("followUp");
  expect(calendarField(apps, "deadline")).toBe("deadline");
  expect(calendarField(apps, "gone")).toBe("followUp");

  const interactions = listFieldsOf(resolveEntityType(interactionType, []));
  expect(calendarField(interactions, null)).toBe("occurredAt");

  const tasks = listFieldsOf(resolveEntityType(taskType, []));
  expect(calendarField(tasks, null)).toBe("day");

  const byKey = Object.fromEntries(apps.map((field) => [field.key, field]));
  expect(isTimedCalendarField(byKey.followUp)).toBe(true);
  expect(isTimedCalendarField(byKey.lastContact)).toBe(true);
  expect(isTimedCalendarField(byKey.applied)).toBe(false);
  expect(isTimedCalendarField(byKey.deadline)).toBe(false);
});

test("moveDateValue shifts day-only, timed, follow-up and repeating reminder values cleanly", () => {
  const apps = resolveEntityType(applicationType, [{ ...custom("deadline", { kind: "date", time: false }), entityType: "applications" }]);
  const fieldOf = (list: readonly { key: string }[], key: string) => {
    const found = list.find((field) => field.key === key);
    if (!found) throw new Error(`missing field ${key}`);
    return found;
  };
  const deadline = fieldOf(apps.fields, "deadline") as (typeof apps.fields)[number];
  const followUp = fieldOf(apps.fields, "followUp") as (typeof apps.fields)[number];
  const interactions = resolveEntityType(interactionType, []);
  const occurredAt = fieldOf(interactions.fields, "occurredAt") as (typeof interactions.fields)[number];
  const tasks = resolveEntityType(taskType, []);
  const taskDay = fieldOf(tasks.fields, "day") as (typeof tasks.fields)[number];

  expect(moveDateValue(deadline, "2026-12-08", { day: "2026-12-10" }, "UTC")).toBe("2026-12-10");
  expect(moveDateValue(occurredAt, "2026-12-08T14:30:00.000Z", { day: "2026-12-10" }, "UTC")).toBe("2026-12-10T14:30:00.000Z");
  expect(moveDateValue(occurredAt, "2026-12-08T14:30:00.000Z", { at: "2026-12-11T09:15:00.000Z" }, "UTC")).toBe("2026-12-11T09:15:00.000Z");
  expect(moveDateValue(followUp, { at: "2026-12-08T14:30:00.000Z", timed: true, note: "Ping" }, { day: "2026-12-10" }, "UTC")).toEqual({
    at: "2026-12-10T14:30:00.000Z",
    timed: true,
    note: "Ping",
  });
  expect(moveDateValue(followUp, { at: "2026-12-08T00:00:00.000Z", timed: false, note: "Ping" }, { at: "2026-12-10T11:00:00.000Z" }, "UTC")).toEqual({
    at: "2026-12-10T11:00:00.000Z",
    timed: true,
    note: "Ping",
  });
  expect(moveDateValue(taskDay, { at: "2026-12-08T00:00:00.000Z", timed: false, repeat: "daily", days: [], anchor: null }, { day: "2026-12-10" }, "UTC")).toMatchObject({
    at: "2026-12-10T00:00:00.000Z",
    timed: false,
    repeat: "daily",
  });
});

test("a board groups by the field asked for when it can, else by the type's board default, else by its first board field", () => {
  const applications = listFieldsOf(resolveEntityType(applicationType, []));
  expect(boardGroup(applications, "role")).toBe("role");
  expect(boardGroup(applications, null)).toBe("stage");
  expect(boardGroup(applications, "notes")).toBe("stage");
  expect(boardGroup(listFieldsOf(resolveEntityType(organizationType, [])), null)).toBe("kind");
  expect(
    boardGroup(
      listFieldsOf(resolveEntityType(contactType, [])).filter((field) => !field.grouping),
      null,
    ),
  ).toBeNull();
});

const waitingField = { key: "waiting", label: waitingStates.title, kind: "fixedOption", fixedList: waitingStates.slug, computed: true } as const;
const tracked = resolveEntityType({ ...contactType, fields: [...contactType.fields, waitingField] }, []);

const thread = (name: string, waiting: WaitingState | null, updatedAt: string, lastContact: string | null = null) => ({
  id: name,
  createdAt: "",
  updatedAt,
  archivedAt: null,
  values: { name, waiting, lastContact },
});
const byRelevance = (records: ReturnType<typeof thread>[], direction: "asc" | "desc" = "asc") =>
  applyListState(records, { ...defaultListState(tracked), sort: { field: relevanceKey, direction } }, listFieldsOf(tracked), { options: () => [], linked: () => [] }, today).records.map(
    (record) => record.id,
  );

test("Relevance is a sort offered only on a type with a Waiting or Last Contact field, never a column, filter or group", () => {
  expect(listFieldsOf(resolveEntityType(organizationType, [])).some((field) => field.key === relevanceKey)).toBe(false);
  const relevance = listFieldsOf(tracked).find((field) => field.key === relevanceKey);
  expect(relevance?.label).toBe(copy.lists.state.relevance);
  expect([relevance?.field, relevance?.column, relevance?.filter, relevance?.grouping, relevance?.text]).toEqual([null, false, null, null, null]);
  expect(relevance?.sortKey).not.toBeNull();
});

test("Relevance on Applications puts Follow-Up Due first, then Quiet, then other open ones, closed ones last, each by newest activity", () => {
  const applications = resolveEntityType(applicationType, []);
  const stage = (id: string, category: string) => ({ id, name: id, color: "gray", position: 0, extras: { category } });
  const stages = [stage("applied", "active"), stage("wishlist", "open"), stage("rejected", "lost"), stage("offer", "won")];
  const application = (name: string, stageId: string, waiting: WaitingState | null, updatedAt: string) => ({ ...thread(name, waiting, updatedAt), values: { stage: stageId, waiting } });
  const records = [
    application("rejected", "rejected", null, "2026-11-22T09:00:00.000Z"),
    application("offer", "offer", null, "2026-11-01T09:00:00.000Z"),
    application("wishlist", "wishlist", null, "2026-11-10T09:00:00.000Z"),
    application("applied", "applied", null, "2026-11-20T09:00:00.000Z"),
    application("quiet", "applied", "quiet", "2026-10-01T09:00:00.000Z"),
    application("due", "applied", "followUpDue", "2026-10-02T09:00:00.000Z"),
  ];
  const context = { options: () => stages, linked: () => [] };
  const sorted = applyListState(records, { ...defaultListState(applications), sort: { field: relevanceKey, direction: "asc" } }, listFieldsOf(applications), context, today);
  expect(sorted.records.map((record) => record.id)).toEqual(["due", "quiet", "applied", "wishlist", "rejected", "offer"]);
});

test("Relevance orders one state by the most recent activity, the later of Last Contact and the last update", () => {
  const records = [
    thread("contactedNov14", "quiet", "2026-11-01T09:00:00.000Z", "2026-11-14T09:00:00.000Z"),
    thread("updatedNov20", "quiet", "2026-11-20T09:00:00.000Z", "2026-11-02T09:00:00.000Z"),
    thread("updatedNov10", "quiet", "2026-11-10T09:00:00.000Z"),
  ];
  expect(byRelevance(records)).toEqual(["updatedNov20", "contactedNov14", "updatedNov10"]);
});

test("Relevance still orders a list where nothing is logged, newest update first", () => {
  const records = [thread("old", null, "2026-10-01T09:00:00.000Z"), thread("new", null, "2026-11-22T09:00:00.000Z"), thread("mid", null, "2026-11-01T09:00:00.000Z")];
  expect(byRelevance(records)).toEqual(["new", "mid", "old"]);
});

test("Relevance on Contacts, which hold no Waiting, is the newest activity first, whatever an old record says", () => {
  const contacts = resolveEntityType(contactType, []);
  const records = [
    thread("updatedNov10", "followUpDue", "2026-11-10T09:00:00.000Z"),
    thread("contactedNov14", null, "2026-11-01T09:00:00.000Z", "2026-11-14T09:00:00.000Z"),
    thread("updatedNov20", null, "2026-11-20T09:00:00.000Z"),
  ];
  const sorted = applyListState(records, { ...defaultListState(contacts), sort: { field: relevanceKey, direction: "asc" } }, listFieldsOf(contacts), { options: () => [], linked: () => [] }, today);
  expect(sorted.records.map((record) => record.id)).toEqual(["updatedNov20", "contactedNov14", "updatedNov10"]);
});
