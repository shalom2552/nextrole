import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import {
  allViewKey,
  type GoalWeek,
  goalWeekQuery,
  goalActivities,
  goalOnKey,
  type HandGoal,
  handGoalsPath,
  copy,
  type CustomFieldDefinition,
  type DatedAnswer,
  datedQuery,
  dayMs,
  defaultDashboard,
  doneFieldOf,
  inViewOrder,
  isEmptyValue,
  type Dashboard,
  type ListState,
  type RecordRef,
  type Reminder,
  optionListColorSettings,
  type Profile,
  type RecentInteractions,
  type RemindersCut,
  remindersQuery,
  type RoutineBlock,
  routineQuery,
  settingDefaults,
  showChoices,
  starterFields,
  type UserOptionList,
  type WaitingRows,
} from "@nextrole/shared";
import { afterAll, beforeAll, expect, test } from "vitest";
import { notificationStates } from "../notifications/table.js";
import { createTestApp, type TestApp } from "../test-app.js";

let testApp: TestApp;
let url: string;

beforeAll(async () => {
  testApp = await createTestApp();
  url = await testApp.app.listen({ host: "127.0.0.1", port: 0 });
});

afterAll(async () => {
  await testApp.close();
});

test("the seed runs on a fresh install, fills the starter fields and makes no second copy of them", { timeout: 120_000 }, async () => {
  await promisify(execFile)(process.execPath, ["--import", "tsx", fileURLToPath(new URL("./seed.ts", import.meta.url))], {
    env: { ...process.env, SEED_API_URL: url },
  });

  const ownOnCards: string[] = [];
  for (const type of ["organizations", "contacts", "applications"] as const) {
    const fields = (await testApp.app.inject({ url: `/api/custom-fields?entityType=${type}` })).json<CustomFieldDefinition[]>();
    const filled = (await testApp.app.inject({ url: `/api/custom-fields/filled?entityType=${type}` })).json<Record<string, number>>();
    const starters = starterFields[type].map((field) => field.label);
    expect(fields.slice(0, starters.length).map((field) => field.label)).toEqual(starters);
    expect(new Set(fields.map((field) => field.label.toLowerCase())).size).toBe(fields.length);
    for (const field of fields.slice(0, starters.length)) expect(filled[field.id], `${type} ${field.label}`).toBeGreaterThan(0);
    ownOnCards.push(
      ...fields
        .slice(starters.length)
        .filter((field) => field.showOnCards)
        .map((field) => field.label),
    );
  }
  expect(ownOnCards.length).toBeGreaterThan(0);
  const applicationFields = (await testApp.app.inject({ url: "/api/custom-fields?entityType=applications" })).json<CustomFieldDefinition[]>();
  expect(applicationFields.find((field) => field.label === copy.starter.fields.deadline)?.showOnCalendar).toBe(true);
  const userLists = (await testApp.app.inject({ url: "/api/option-lists" })).json<UserOptionList[]>();
  expect(userLists.some((list) => list.colored)).toBe(true);
  expect(userLists.some((list) => !list.colored)).toBe(true);
  const prioritiesId = userLists.find((list) => list.title === copy.starter.lists.priorities.title)?.id;
  const priorityOptions = (await testApp.app.inject({ url: `/api/option-lists/${prioritiesId}` })).json<{ id: string }[]>();
  const priorityField = applicationFields.find((field) => field.label === copy.starter.fields.priority)?.id as string;
  const pickedPriorities = new Set((await testApp.app.inject({ url: "/api/entities/applications" })).json<{ values: Record<string, unknown> }[]>().map(({ values }) => values[priorityField]));
  expect(priorityOptions.filter((option) => !pickedPriorities.has(option.id))).toEqual([]);
  const settings = (await testApp.app.inject({ url: "/api/settings" })).json<Record<string, unknown>>();
  const builtInColors = Object.keys(optionListColorSettings).map((key) => settings[key]);
  expect(builtInColors).toContain(true);
  expect(builtInColors).toContain(false);
  expect(settings.digestDays).not.toEqual(settingDefaults.digestDays);
  expect(goalActivities.filter(({ key, on }) => settings[goalOnKey(key)] !== on)).not.toEqual([]);
  const handGoals = (await testApp.app.inject({ url: handGoalsPath })).json<HandGoal[]>();
  expect(handGoals.some((goal) => goal.on && goal.number > 1)).toBe(true);
  expect(handGoals.some((goal) => !goal.on)).toBe(true);

  const roles = new Set((await testApp.app.inject({ url: "/api/option-lists/roles" })).json<{ id: string }[]>().map((role) => role.id));
  const picked = (await testApp.app.inject({ url: "/api/entities/applications" })).json<{ values: { role: string | null } }[]>().flatMap(({ values }) => values.role ?? []);
  expect(picked.length).toBeGreaterThan(0);
  expect(picked.every((role) => roles.has(role))).toBe(true);

  const appliedDays = (await testApp.app.inject({ url: "/api/entities/applications" })).json<{ values: { applied: string | null } }[]>().map(({ values }) => values.applied);
  const daysAgo = appliedDays.flatMap((at) => (at === null ? [] : [(Date.now() - Date.parse(at)) / dayMs]));
  expect(appliedDays.some((at) => at === null)).toBe(true);
  expect(daysAgo.some((days) => days < 7)).toBe(true);
  expect(daysAgo.some((days) => days > 7)).toBe(true);
  expect(daysAgo.every((days) => days >= 0 && days <= 60)).toBe(true);
  const views = (await testApp.app.inject({ url: "/api/views?entityType=applications" })).json<{ name: string; key: string | null; state: { filters?: { field: string }[] } }[]>();
  expect(views.find((view) => view.name === "Applied in the Past 7 Days")?.state.filters?.[0]?.field).toBe("applied");

  const list = (await testApp.app.inject({ url: "/api/entities/interactions" })).json<
    { values: { kind: string; direction: string; medium: string | null; occurredAt: string; contacts: string[]; applications: string[]; organizations: string[] } }[]
  >();
  const values = list.map((record) => record.values);
  expect(new Set(values.map((value) => value.kind))).toEqual(new Set(["message", "call", "meeting"]));
  expect(new Set(values.map((value) => value.direction))).toEqual(new Set(["outgoing", "incoming"]));
  expect(values.some((value) => value.medium === null)).toBe(true);
  expect(values.some((value) => value.medium !== null)).toBe(true);
  expect(values.some((value) => Date.parse(value.occurredAt) > Date.now())).toBe(true);
  expect(values.some((value) => Date.parse(value.occurredAt) < Date.now())).toBe(true);
  expect(values.some((value) => value.contacts.length + value.applications.length + value.organizations.length > 1)).toBe(true);
  expect(values.some((value) => value.applications.length > 0)).toBe(true);
  expect(values.some((value) => value.organizations.length > 0)).toBe(true);
  const tabs = views.filter(inViewOrder);
  expect(tabs[0]?.key).toBe(allViewKey);
  expect(tabs[1]?.name).toBe("Open Pipeline");
  const interactionViews = (await testApp.app.inject({ url: "/api/views?entityType=interactions" })).json<{ name: string; state: unknown }[]>();
  expect(interactionViews.find((view) => view.name === "About an Application, by Contact")?.state).toMatchObject({
    filters: [{ field: "applications", type: "options", ids: [], empty: true, not: true }],
    group: "contacts",
  });
  expect(values.some((value) => value.applications.length > 0 && value.contacts.length > 0)).toBe(true);

  type Followed = { values: { waiting?: string | null; followUp: { at: string; timed: boolean; note: string | null } | null } };
  const records = {
    applications: (await testApp.app.inject({ url: "/api/entities/applications" })).json<Followed[]>(),
    contacts: (await testApp.app.inject({ url: "/api/entities/contacts" })).json<Followed[]>(),
  };
  const states = (type: keyof typeof records) => new Set(records[type].map((record) => record.values.waiting));
  expect(states("applications")).toEqual(new Set(["followUpDue", "quiet", null]));
  expect(records.contacts.every((record) => !Object.hasOwn(record.values, "waiting"))).toBe(true);

  const followUps = [...records.applications, ...records.contacts].flatMap((record) => record.values.followUp ?? []);
  const today = new Date().toISOString().slice(0, 10);
  expect(followUps.some((followUp) => followUp.at.slice(0, 10) === today)).toBe(true);
  expect(followUps.some((followUp) => followUp.at.slice(0, 10) < today)).toBe(true);
  expect(followUps.some((followUp) => followUp.at.slice(0, 10) > today)).toBe(true);
  expect(followUps.some((followUp) => followUp.timed && followUp.note !== null)).toBe(true);

  for (const [type, name] of [
    ["applications", copy.terms.waiting.title],
    ["applications", copy.terms.quiet.title],
  ] as const) {
    const saved = (await testApp.app.inject({ url: `/api/views?entityType=${type}` })).json<{ name: string; state: { filters?: { field: string; values?: string[] }[] } }[]>();
    const filter = saved.find((view) => view.name === name)?.state.filters?.find((entry) => entry.field === "waiting");
    expect(filter?.values, `${type} ${name}`).toBeDefined();
    expect(
      records[type].some((record) => filter?.values?.includes(record.values.waiting ?? "")),
      `${type} ${name}`,
    ).toBe(true);
  }

  const profile = (await testApp.app.inject({ url: "/api/profile" })).json<Profile>();
  for (const [key, value] of Object.entries(profile)) expect(isEmptyValue(value), key).toBe(false);

  const dashboard = (await testApp.app.inject({ url: "/api/dashboard" })).json<Dashboard>();
  expect(dashboard.sides).toBe("both");
  for (const kind of [...defaultDashboard.widgets.map((widget) => widget.kind), "today", "tasks", "timeline"])
    expect(
      dashboard.widgets.some((widget) => widget.kind === kind),
      kind,
    ).toBe(true);
  const sticky = dashboard.widgets.find((widget) => widget.kind === "stickyNote");
  expect(sticky?.home).toBe("left");
  const pinned = (await testApp.app.inject({ url: `/api/entities/notes/${sticky?.options.note}` })).json<{ values: { body: unknown } }>();
  expect(JSON.stringify(pinned.values.body)).toContain('"mention"');
  const shown = (await testApp.app.inject({ url: remindersQuery("UTC") })).json<RemindersCut>().reminders;
  expect(shown.some((reminder) => Date.parse(reminder.at) <= Date.now())).toBe(true);
  expect(shown.some((reminder) => Date.parse(reminder.at) > Date.now())).toBe(true);
  expect(shown.some((reminder) => reminder.repeat !== "never")).toBe(true);

  const waiting = (await testApp.app.inject({ url: "/api/waiting" })).json<WaitingRows>().states;
  expect(new Set(waiting.followUpDue.rows.map((row) => row.record.type))).toEqual(new Set(["applications", "contacts"]));
  expect(new Set(waiting.quiet.rows.map((row) => row.record.type))).toEqual(new Set(["applications"]));
  expect(waiting.quiet.rows.some((row) => row.detail === null)).toBe(true);
  expect(waiting.quiet.rows.some((row) => row.detail !== null)).toBe(true);
  expect(waiting.followUpDue.rows.some((row) => row.detail)).toBe(true);
  const recent = (await testApp.app.inject({ url: "/api/interactions/recent" })).json<RecentInteractions>();
  expect(recent.interactions.length).toBeGreaterThan(showChoices[0]);
  const stages = (await testApp.app.inject({ url: "/api/option-lists/stages" })).json<{ id: string; extras: { category: string } }[]>();
  const heldStages = new Set((await testApp.app.inject({ url: "/api/entities/applications" })).json<{ values: { stage: string } }[]>().map(({ values }) => values.stage));
  expect(stages.filter((stage) => !heldStages.has(stage.id))).toEqual([]);

  const archivedOf = (type: string) => testApp.app.inject({ url: `/api/entities/${type}?archived=true` }).then((response) => response.json<{ values: { stage: string } }[]>());
  const lost = new Set(stages.filter((stage) => stage.extras.category === "lost").map((stage) => stage.id));
  expect((await archivedOf("applications")).map(({ values }) => lost.has(values.stage))).toEqual([true]);
  expect(await archivedOf("contacts")).toHaveLength(1);

  const zone = "UTC";
  const { notifications } = (await testApp.app.inject({ url: `/api/notifications?timeZone=${zone}` })).json<{ notifications: { kind: string; record: { type: string; id: string } | null }[] }>();
  const kinds = new Set(notifications.map((notification) => notification.kind));
  for (const kind of ["followUpDue", "reminderDue", "quiet", "planned", "blockStart"]) expect(kinds.has(kind), kind).toBe(true);
  type Reminded = {
    values: { body: unknown; reminder: { at: string; timed: boolean; repeat: string; days: number[]; every?: number; until?: string } | null; state: string; pinned: boolean; color: string | null };
  };
  const ownNotes = (await testApp.app.inject({ url: "/api/entities/notes" })).json<Reminded[]>().map((record) => record.values);
  const dated = ownNotes.flatMap((values) => (values.reminder ? [{ ...values, ...values.reminder, at: Date.parse(values.reminder.at) }] : []));
  const open = dated.filter((values) => values.state === "open");
  expect(ownNotes.some((values) => values.reminder === null && JSON.stringify(values.body).includes('"mention"'))).toBe(true);
  const ticks = ownNotes.flatMap((values) => [...JSON.stringify(values.body).matchAll(/"checked":(true|false)/g)].map((match) => match[1]));
  expect(new Set(ticks)).toEqual(new Set(["true", "false"]));
  expect(open.some((values) => values.timed && values.at <= Date.now())).toBe(true);
  expect(open.some((values) => !values.timed && new Date(values.at).toISOString().slice(0, 10) === today)).toBe(true);
  expect(open.some((values) => values.at < Date.now() - 2 * dayMs)).toBe(true);
  expect(open.some((values) => values.at > Date.now() + 5 * dayMs && values.repeat === "never")).toBe(true);
  expect(open.some((values) => values.repeat === "weekly" && values.at <= Date.now())).toBe(true);
  expect(open.some((values) => values.repeat === "weekly" && values.days.length > 1)).toBe(true);
  expect(open.some((values) => values.repeat === "monthly" && values.at > Date.now())).toBe(true);
  expect(open.some((values) => values.repeat === "monthly" && values.every === 2)).toBe(true);
  expect(open.some((values) => values.repeat !== "never" && values.until !== undefined && values.until > today)).toBe(true);
  expect(dated.some((values) => values.state === "done")).toBe(true);
  expect(ownNotes.filter((values) => values.pinned)).toHaveLength(2);
  expect(ownNotes.filter((values) => values.color !== null).length).toBeGreaterThan(1);
  const planned = notifications.find((notification) => notification.kind === "planned");
  const interaction = (await testApp.app.inject({ url: `/api/entities/interactions/${planned?.record?.id}` })).json<{ values: { contacts: string[]; applications: string[] } }>();
  expect(interaction.values.contacts.length).toBeGreaterThan(0);
  expect(interaction.values.applications.length).toBeGreaterThan(0);
  expect(open.some((values) => values.repeat === "daily")).toBe(true);
  const mentionTypes = new Set(ownNotes.flatMap((values) => [...JSON.stringify(values.body).matchAll(/"attrs":\{[^}]*"type":"(\w+)"/g)].map((match) => match[1])));
  expect(mentionTypes).toEqual(new Set(["contacts", "organizations", "applications", "notes"]));

  const marks = await testApp.database.db.select().from(notificationStates);
  expect(marks.some((mark) => mark.readAt !== null && mark.dismissedAt === null)).toBe(true);
  expect(marks.some((mark) => mark.dismissedAt !== null)).toBe(true);
  for (const type of ["organizations", "interactions", "notes", "tasks"]) expect(await archivedOf(type), type).toHaveLength(1);

  type Ticked = { values: Record<string, unknown> & { day: Reminder | null; state: string; links: RecordRef[]; notes: unknown } };
  const linkTypes = (values: { links: RecordRef[] }) => values.links.map((link) => link.type);
  const ownTasks = (await testApp.app.inject({ url: "/api/entities/tasks" })).json<Ticked[]>().map((record) => record.values);
  const taskDay = (values: Ticked["values"]) => (values.day ? new Date(values.day.at).toISOString().slice(0, 10) : null);
  const openTasks = ownTasks.filter((values) => values.state === "open");
  expect(openTasks.some((values) => values.day === null)).toBe(true);
  expect(openTasks.some((values) => values.day?.timed === false && taskDay(values) === today)).toBe(true);
  expect(openTasks.some((values) => values.day?.timed === true && Date.parse(values.day.at) > Date.now())).toBe(true);
  expect(openTasks.some((values) => values.day?.timed === true && Date.parse(values.day.at) <= Date.now() && Date.parse(values.day.at) > Date.now() - dayMs)).toBe(true);
  expect(openTasks.some((values) => values.day?.timed === false && Date.parse(values.day.at) < Date.now() - 2 * dayMs)).toBe(true);
  expect(openTasks.some((values) => values.day?.timed === true && Date.parse(values.day.at) < Date.now() - 2 * 60 * 60_000)).toBe(true);
  expect(openTasks.some((values) => values.day !== null && Date.parse(values.day.at) > Date.now() + 5 * dayMs)).toBe(true);
  expect(ownTasks.filter((values) => values.state === "done").length).toBeGreaterThan(1);
  const { counts } = (await testApp.app.inject({ url: goalWeekQuery({ day: today, timeZone: "UTC", weekStart: "monday" }) })).json<GoalWeek>();
  expect(counts.tasksDone).toBeGreaterThan(1);
  expect(counts.organizationsAdded).toBeGreaterThan(1);
  expect(openTasks.some((values) => values.day?.repeat === "daily" && values.day.every === 3)).toBe(true);
  const repeatingTasks = openTasks.filter((values) => values.day && values.day.repeat !== "never");
  const daysOff = (days: number) => new Date(Date.now() + days * dayMs).toISOString().slice(0, 10);
  expect(repeatingTasks.some((values) => values.day?.repeat === "daily" && values.day.every === undefined && taskDay(values) === today)).toBe(true);
  expect(repeatingTasks.some((values) => values.day?.repeat === "daily" && taskDay(values) === daysOff(-3))).toBe(true);
  expect(repeatingTasks.some((values) => values.day?.repeat === "weekly" && values.day.timed && values.day.days.includes(5))).toBe(true);
  expect(repeatingTasks.some((values) => values.day?.repeat === "monthly" && values.day.at.slice(8, 10) === "31")).toBe(true);
  expect(repeatingTasks.some((values) => values.day?.until !== undefined && values.day.until > today && values.day.until <= daysOff(7))).toBe(true);
  expect(new Set(ownTasks.flatMap(linkTypes))).toEqual(new Set(["applications", "contacts", "organizations", "notes"]));
  expect(ownTasks.some((values) => values.links.length > 1 && JSON.stringify(values.notes).includes('"mention"'))).toBe(true);
  const doneField = doneFieldOf((await testApp.app.inject({ url: "/api/custom-fields?entityType=tasks" })).json<CustomFieldDefinition[]>());
  const statusOf = (values: Ticked["values"]) => values[doneField?.id ?? ""] ?? null;
  expect(new Set(openTasks.map(statusOf).filter((status) => status !== null)).size).toBeGreaterThan(1);
  expect(openTasks.some((values) => statusOf(values) === doneField?.done)).toBe(false);
  expect(ownTasks.filter((values) => values.state === "done").every((values) => statusOf(values) === doneField?.done)).toBe(true);

  const contactFields = (await testApp.app.inject({ url: "/api/custom-fields?entityType=contacts" })).json<CustomFieldDefinition[]>();
  expect(contactFields.some((field) => field.kind === "date" && field.time && field.showOnCalendar)).toBe(true);
  const interactionFields = (await testApp.app.inject({ url: "/api/custom-fields?entityType=interactions" })).json<CustomFieldDefinition[]>();
  const interactionFilled = (await testApp.app.inject({ url: "/api/custom-fields/filled?entityType=interactions" })).json<Record<string, number>>();
  expect(interactionFields.some((field) => field.kind === "list" && (interactionFilled[field.id] ?? 0) > 0)).toBe(true);

  type Saved = { id: string; name: string; state: ListState };
  const allViews: Saved[] = [];
  for (const type of ["organizations", "contacts", "applications", "interactions"]) allViews.push(...(await testApp.app.inject({ url: `/api/views?entityType=${type}` })).json<Saved[]>());
  expect(allViews.some(({ state }) => state.viewType === "kanban" && state.hiddenColumns.length > 0 && state.hideEmpty && (state.cardFields?.length ?? 0) > 0)).toBe(true);
  expect(allViews.some(({ state }) => state.viewType === "calendar" && state.calendarField === "occurredAt" && state.calendarMode === "week")).toBe(true);
  expect(allViews.some(({ state }) => state.showArchived)).toBe(true);
  expect(allViews.some(({ state }) => state.columns !== null)).toBe(true);
  const widgetViews = dashboard.widgets.filter((widget) => widget.kind === "savedView").map((widget) => allViews.find((view) => view.id === widget.options.view)?.state.viewType);
  expect(new Set(widgetViews)).toEqual(new Set(["table", "kanban"]));

  const day = (days: number) => new Date(Date.now() + days * dayMs).toISOString().slice(0, 10);
  const week = (await testApp.app.inject({ url: datedQuery({ from: day(-3), to: day(3), timeZone: zone, weekStart: "monday" }) })).json<DatedAnswer>();
  expect(new Set(week.items.map((item) => item.type))).toEqual(new Set(["applications", "contacts", "interactions", "notes", "blocks", "tasks"]));
  const ownBlocks = week.items.filter((item) => item.type === "blocks");
  expect(ownBlocks.every((item) => item.at !== null && item.end !== null && item.end > item.at)).toBe(true);
  expect(ownBlocks.some((item) => item.color !== null)).toBe(true);
  expect(ownBlocks.some((item) => item.color === null)).toBe(true);
  type Block = {
    id: string;
    values: {
      name: string;
      color: string | null;
      start: Reminder;
      end: string;
      series: string | null;
      seriesDay: string | null;
      skipped: boolean;
      routine: boolean;
      remind: number | null;
      links: RecordRef[];
      notes: unknown;
    };
  };
  const blockRecords = (await testApp.app.inject({ url: "/api/entities/blocks" })).json<Block[]>();
  const allBlocks = blockRecords.map(({ values }) => values);
  expect(allBlocks.length).toBeGreaterThan(10);
  expect(allBlocks.some((values) => values.name.length >= 70)).toBe(true);
  const series = allBlocks.filter((values) => values.start.repeat !== "never");
  expect(series.some((values) => values.start.repeat === "weekly" && values.start.days.length === 5)).toBe(true);
  expect(series.some((values) => values.start.repeat === "monthly" && values.start.at.slice(8, 10) === "31")).toBe(true);
  expect(series.some((values) => values.start.repeat === "daily" && values.end.slice(0, 10) > values.start.at.slice(0, 10))).toBe(true);
  expect(series.some((values) => values.start.until !== undefined && values.start.until <= day(-3))).toBe(true);
  expect(series.some((values) => values.start.repeat === "weekly" && values.start.every === 2)).toBe(true);
  const reminded = allBlocks.filter((values) => values.remind !== null);
  expect(reminded.some((values) => values.routine)).toBe(true);
  expect(reminded.some((values) => !values.routine && values.start.repeat !== "never")).toBe(true);
  expect(reminded.some((values) => values.start.repeat === "never")).toBe(true);
  const split = series.filter((values) => values.name === "Morning Reading");
  expect(split.map((values) => values.start.until ?? values.start.at.slice(0, 10)).toSorted()).toEqual([day(-1), day(0)]);
  const parts = allBlocks.filter((values) => values.series !== null);
  const byId = new Map(blockRecords.map((record) => [record.id, record.values]));
  expect(parts.some((part) => !part.skipped && part.color !== null && byId.get(part.series ?? "")?.color === part.color && byId.get(part.series ?? "")?.name !== part.name)).toBe(true);
  expect(allBlocks.some((values) => new Set(linkTypes(values)).size === 3 && JSON.stringify(values.notes).includes('"mention"'))).toBe(true);
  expect(series.some((values) => values.links.length > 0 && parts.some((part) => byId.get(part.series ?? "") === values))).toBe(true);
  expect(week.items.some((item) => item.type === "blocks" && item.occurrence !== undefined && item.linked !== undefined)).toBe(true);
  expect(series.some((values) => values.notes !== null && parts.some((part) => byId.get(part.series ?? "") === values))).toBe(true);
  expect(parts.every((part) => part.notes === null && part.links.length === 0)).toBe(true);
  expect((await testApp.app.inject({ url: routineQuery(zone) })).json<RoutineBlock[]>().length).toBeGreaterThanOrEqual(6);
  expect(series.some((values) => values.routine && values.start.until !== undefined)).toBe(true);
  expect(
    series
      .filter((values) => values.routine && JSON.stringify(values.notes).includes('"mention"'))
      .map((values) => values.start.until === undefined)
      .toSorted(),
  ).toEqual([false, true]);
  expect(series.some((values) => !values.routine && values.series === null)).toBe(true);
  expect(parts.some((part) => part.skipped && byId.get(part.series ?? "")?.routine)).toBe(true);
  expect(week.items.some((item) => item.routine)).toBe(true);
  expect(week.items.some((item) => item.type === "blocks" && item.occurrence !== undefined && !item.routine)).toBe(true);
  expect(parts.map((values) => [values.skipped, (values.seriesDay ?? "") > today])).toEqual(
    expect.arrayContaining([
      [false, true],
      [true, true],
    ]),
  );
  expect(new Set(week.items.filter((item) => item.type === "contacts").map((item) => item.field)).size).toBe(2);
  const noteDays = new Set(week.items.filter((item) => item.type === "notes").map((item) => item.day));
  expect([0, 1, 2, 3].every((days) => noteDays.has(day(days)))).toBe(true);
  expect(week.items.some((item) => item.type === "notes" && item.day < today)).toBe(true);
  const strip = week.items.filter((item) => item.at === null || item.allDay);
  const stripOn = (on: string) => strip.filter((item) => item.day === on);
  const tasksOn = (on: string) => stripOn(on).filter((item) => item.type === "tasks");
  const days = [...new Set(strip.map((item) => item.day))];
  expect(days.some((on) => tasksOn(on).length > 1 && stripOn(on).length > tasksOn(on).length)).toBe(true);
  expect(days.some((on) => tasksOn(on).length > 0 && tasksOn(on).every((item) => item.done) && stripOn(on).length === tasksOn(on).length)).toBe(true);
  expect(openTasks.filter((values) => values.day === null && values.links.length > 0).length).toBeGreaterThan(0);
  expect(week.items.some((item) => item.type === "tasks" && item.linked !== undefined && item.linked.more > 0)).toBe(true);
});
