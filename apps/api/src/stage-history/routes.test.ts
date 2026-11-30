import { copy, type EntityRecord, type Option, type StageHistoryEntry } from "@nextrole/shared";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { eq, sql } from "drizzle-orm";
import { applicationStageHistory, applications, organizations, settings, stages as stageTable } from "../db/schema.js";
import { withoutJournal } from "../journal/journal.js";
import { stageHistories } from "./applied.js";
import { countStatements, createTestApp, optionNamed, type TestApp, whileHeld } from "../test-app.js";
import { entryGone } from "./store.js";

let testApp: TestApp;
let stages: Option[];
let clock: Date;

const start = new Date("2026-11-18T09:00:00.000Z");
const minutes = (count: number) => count * 60_000;
const at = (offset: number) => new Date(start.getTime() + offset);
const iso = (offset: number) => at(offset).toISOString();

beforeAll(async () => {
  testApp = await createTestApp({ now: () => clock });
  stages = (await request("GET", "/api/option-lists/stages")).json();
});

afterAll(async () => {
  await testApp.close();
});

beforeEach(async () => {
  clock = start;
  await withoutJournal(testApp.database.db, async (tx) => {
    await tx.delete(organizations);
    await tx.delete(settings);
  });
});

function request(method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE", url: string, payload?: object) {
  return testApp.app.inject({ method, url, payload });
}

function stage(name: string): string {
  const found = stages.find((option) => option.name === name);
  if (!found) throw new Error(`no stage ${name}`);
  return found.id;
}

async function application(stageName?: string): Promise<EntityRecord> {
  const organization = await request("POST", "/api/entities/organizations", { name: "Acme" });
  const response = await request("POST", "/api/entities/applications", {
    organization: organization.json().data.id,
    role: await optionNamed(testApp, "roles", "Backend engineer"),
    ...(stageName && { stage: stage(stageName) }),
  });
  expect(response.statusCode, response.body).toBe(200);
  return response.json().data;
}

async function moveTo(id: string, stageName: string, offset: number) {
  clock = at(offset);
  const response = await request("PATCH", `/api/entities/applications/${id}`, { stage: stage(stageName) });
  expect(response.statusCode, response.body).toBe(200);
  return response.json();
}

async function history(id: string): Promise<{ stage: string; at: string }[]> {
  const response = await request("GET", `/api/entities/applications/${id}/stage-history`);
  expect(response.statusCode, response.body).toBe(200);
  return (response.json() as StageHistoryEntry[]).map((entry) => ({
    stage: stages.find((option) => option.id === entry.stageId)?.name ?? entry.stageId,
    at: entry.enteredAt,
  }));
}

async function currentStage(id: string): Promise<string | undefined> {
  const record: EntityRecord = (await request("GET", `/api/entities/applications/${id}`)).json();
  return stages.find((option) => option.id === record.values.stage)?.name;
}

async function graceMinutes(value: number) {
  expect((await request("PATCH", "/api/settings", { stageGraceMinutes: value })).statusCode).toBe(200);
}

const undo = (id: string) => request("POST", `/api/changes/${id}/undo`);
const redo = () => request("POST", "/api/changes/redo-latest");

const entriesOf = (id: string) => request("GET", `/api/entities/applications/${id}/stage-history`).then((response) => response.json() as StageHistoryEntry[]);

test("a new Application starts its history with its first Stage, entered now", async () => {
  const created = await application();
  expect(await history(created.id)).toEqual([{ stage: "Wishlist", at: iso(0) }]);
});

test("a Stage change after the grace window adds an entry, newest first", async () => {
  const created = await application();
  await moveTo(created.id, "Applied", minutes(10));
  expect(await history(created.id)).toEqual([
    { stage: "Applied", at: iso(minutes(10)) },
    { stage: "Wishlist", at: iso(0) },
  ]);
});

test("a change inside the grace window replaces the last entry and keeps its time", async () => {
  const created = await application();
  await moveTo(created.id, "Applied", minutes(10));
  await moveTo(created.id, "Offer", minutes(12));
  await moveTo(created.id, "Interviewing", minutes(14.5));
  expect(await history(created.id)).toEqual([
    { stage: "Interviewing", at: iso(minutes(10)) },
    { stage: "Wishlist", at: iso(0) },
  ]);
  expect(await currentStage(created.id)).toBe("Interviewing");
});

test("going back to the Stage before inside the window removes the last entry", async () => {
  const created = await application();
  await moveTo(created.id, "Applied", minutes(10));
  await moveTo(created.id, "Wishlist", minutes(11));
  expect(await history(created.id)).toEqual([{ stage: "Wishlist", at: iso(0) }]);
  expect(await currentStage(created.id)).toBe("Wishlist");
});

test("the first entry itself is replaced inside the window", async () => {
  const created = await application();
  await moveTo(created.id, "Applied", minutes(1));
  expect(await history(created.id)).toEqual([{ stage: "Applied", at: iso(0) }]);
});

test("the window ends exactly at the grace setting", async () => {
  await graceMinutes(5);
  const created = await application();
  await moveTo(created.id, "Applied", minutes(5) - 1);
  expect(await history(created.id)).toEqual([{ stage: "Applied", at: iso(0) }]);
  await moveTo(created.id, "Offer", minutes(5));
  expect(await history(created.id)).toEqual([
    { stage: "Offer", at: iso(minutes(5)) },
    { stage: "Applied", at: iso(0) },
  ]);
});

test("a grace of 0 records every change", async () => {
  await graceMinutes(0);
  const created = await application();
  await moveTo(created.id, "Applied", 0);
  await moveTo(created.id, "Wishlist", 0);
  expect((await history(created.id)).map((entry) => entry.stage)).toEqual(expect.arrayContaining(["Wishlist", "Applied", "Wishlist"]));
  expect(await history(created.id)).toHaveLength(3);
});

test("a save that leaves the Stage as it is writes no entry", async () => {
  const created = await application("Applied");
  const saved = await moveTo(created.id, "Applied", minutes(30));
  expect(saved.change).toBeNull();
  const renamed = await request("PATCH", `/api/entities/applications/${created.id}`, { role: await optionNamed(testApp, "roles", "Staff engineer"), stage: stage("Applied") });
  expect(renamed.statusCode).toBe(200);
  expect(await history(created.id)).toEqual([{ stage: "Applied", at: iso(0) }]);
});

test("a duplicate starts its own history at its reset Stage; the original's is not copied", async () => {
  const created = await application("Applied");
  await moveTo(created.id, "Offer", minutes(10));
  clock = at(minutes(20));
  const copy = await request("POST", `/api/entities/applications/${created.id}/duplicate`, {});
  expect(copy.statusCode, copy.body).toBe(200);
  expect(await history(copy.json().data.id)).toEqual([{ stage: "Wishlist", at: iso(minutes(20)) }]);
  expect(await history(created.id)).toHaveLength(2);
});

test("undo and redo of an added, replaced or removed entry put the history back", async () => {
  const created = await application();
  const before = await history(created.id);

  const added = await moveTo(created.id, "Applied", minutes(10));
  const afterAdd = await history(created.id);
  expect((await undo(added.change.id)).statusCode).toBe(200);
  expect(await history(created.id)).toEqual(before);
  expect((await redo()).statusCode).toBe(200);
  expect(await history(created.id)).toEqual(afterAdd);

  const replaced = await moveTo(created.id, "Offer", minutes(11));
  expect((await undo(replaced.change.id)).statusCode).toBe(200);
  expect(await history(created.id)).toEqual(afterAdd);
  expect(await currentStage(created.id)).toBe("Applied");
  expect((await redo()).statusCode).toBe(200);
  expect(await history(created.id)).toEqual([
    { stage: "Offer", at: iso(minutes(10)) },
    { stage: "Wishlist", at: iso(0) },
  ]);

  const removed = await moveTo(created.id, "Wishlist", minutes(12));
  expect(await history(created.id)).toEqual(before);
  expect((await undo(removed.change.id)).statusCode).toBe(200);
  expect((await history(created.id))[0]).toEqual({ stage: "Offer", at: iso(minutes(10)) });
  expect(await currentStage(created.id)).toBe("Offer");
});

test("undoing an Application's delete brings its history back, and undoing its create takes it away", async () => {
  const created = await application();
  await moveTo(created.id, "Applied", minutes(10));
  const before = await entriesOf(created.id);

  const references = await request("GET", `/api/entities/applications/${created.id}/references`);
  expect(references.json()).toEqual({ removedFrom: 0, deleted: [] });

  const deleted = await request("DELETE", `/api/entities/applications/${created.id}`);
  expect((await request("GET", `/api/entities/applications/${created.id}/stage-history`)).statusCode).toBe(404);
  expect((await undo(deleted.json().change.id)).statusCode).toBe(200);
  expect(await entriesOf(created.id)).toEqual(before);

  const fresh = await request("POST", "/api/entities/applications", { organization: created.values.organization });
  expect((await undo(fresh.json().change.id)).statusCode).toBe(200);
  expect((await testApp.database.db.select().from(applicationStageHistory).where(eq(applicationStageHistory.applicationId, fresh.json().data.id))).length).toBe(0);
});

test("deleting a Stage moves the entries to its replacement; one only history uses still asks for one", async () => {
  await graceMinutes(0);
  const added = await request("POST", "/api/option-lists/stages", { name: "Phone screen" });
  expect(added.statusCode, added.body).toBe(200);
  const phoneScreen: string = added.json().data.id;
  const current: Option[] = (await request("GET", "/api/option-lists/stages")).json();
  const created = await application();
  clock = at(minutes(1));
  await request("PATCH", `/api/entities/applications/${created.id}`, { stage: phoneScreen });
  await moveTo(created.id, "Applied", minutes(3));
  const organization = await request("POST", "/api/entities/organizations", { name: "Globex" });
  const other = await request("POST", "/api/entities/applications", { organization: organization.json().data.id, stage: phoneScreen });

  const usages = await request("GET", `/api/option-lists/stages/${phoneScreen}/usages`);
  expect(usages.json()).toMatchObject({ records: 1, history: 1 });

  const save = (replacements: Record<string, string>) =>
    request("PUT", "/api/option-lists/stages", {
      options: current.filter((option) => option.id !== phoneScreen),
      deleted: [phoneScreen],
      replacements,
    });
  const refused = await save({});
  expect(refused.statusCode).toBe(409);
  expect(refused.json().message).toBe(copy.server.optionLists.inUseError("Phone screen", { records: 1, links: 0, history: 1 }));

  await request("DELETE", `/api/entities/applications/${other.json().data.id}`);
  expect((await save({})).json().message).toBe(copy.server.optionLists.inUseError("Phone screen", { records: 0, links: 0, history: 1 }));

  const saved = await save({ [phoneScreen]: stage("Interviewing") });
  expect(saved.statusCode, saved.body).toBe(200);
  expect((await history(created.id)).map((entry) => entry.stage)).toEqual(["Applied", "Interviewing", "Wishlist"]);
});

test("undo and redo of a Stage save that moved history entries put the entries and Stages back", async () => {
  await graceMinutes(0);
  const added = await request("POST", "/api/option-lists/stages", { name: "Recruiter call" });
  expect(added.statusCode, added.body).toBe(200);
  const recruiterCall: string = added.json().data.id;
  const current: Option[] = (await request("GET", "/api/option-lists/stages")).json();
  const past = await application();
  clock = at(minutes(1));
  await request("PATCH", `/api/entities/applications/${past.id}`, { stage: recruiterCall });
  await moveTo(past.id, "Applied", minutes(3));
  const organization = await request("POST", "/api/entities/organizations", { name: "Globex" });
  const holding: EntityRecord = (await request("POST", "/api/entities/applications", { organization: organization.json().data.id, stage: recruiterCall })).json().data;

  const before = [await entriesOf(past.id), await entriesOf(holding.id)];
  const saved = await request("PUT", "/api/option-lists/stages", {
    options: current.filter((option) => option.id !== recruiterCall),
    deleted: [recruiterCall],
    replacements: { [recruiterCall]: stage("Interviewing") },
  });
  expect(saved.statusCode, saved.body).toBe(200);
  const after = [await entriesOf(past.id), await entriesOf(holding.id)];
  expect((await history(past.id)).map((entry) => entry.stage)).toEqual(["Applied", "Interviewing", "Wishlist"]);
  expect(await currentStage(holding.id)).toBe("Interviewing");

  expect((await undo(saved.json().change.id)).statusCode).toBe(200);
  expect([await entriesOf(past.id), await entriesOf(holding.id)]).toEqual(before);
  const restored: EntityRecord = (await request("GET", `/api/entities/applications/${holding.id}`)).json();
  expect(restored.values.stage).toBe(recruiterCall);

  expect((await redo()).statusCode).toBe(200);
  expect([await entriesOf(past.id), await entriesOf(holding.id)]).toEqual(after);
  expect(await currentStage(holding.id)).toBe("Interviewing");
});

test("an entry can be added at any past time; the Application takes the newest entry's Stage", async () => {
  const created = await application();
  clock = at(minutes(60));

  const backdated = await request("POST", `/api/entities/applications/${created.id}/stage-history`, {
    stageId: stage("Applied"),
    enteredAt: iso(-minutes(60)),
  });
  expect(backdated.statusCode, backdated.body).toBe(200);
  expect(backdated.json().data.entries).toHaveLength(2);
  expect(stages.find((option) => option.id === backdated.json().data.record.values.stage)?.name).toBe("Wishlist");

  const newest = await request("POST", `/api/entities/applications/${created.id}/stage-history`, {
    stageId: stage("Offer"),
    enteredAt: iso(minutes(1)),
  });
  expect(newest.statusCode, newest.body).toBe(200);
  expect(await currentStage(created.id)).toBe("Offer");
  expect(await history(created.id)).toEqual([
    { stage: "Offer", at: iso(minutes(1)) },
    { stage: "Wishlist", at: iso(0) },
    { stage: "Applied", at: iso(-minutes(60)) },
  ]);
});

test("a write's label says what it did to which entry, or the Stage it moved the Application to", async () => {
  await graceMinutes(0);
  const created = await application();
  const url = `/api/entities/applications/${created.id}/stage-history`;
  const labelOf = (response: { json: () => { change: { label: string } } }) => response.json().change.label;
  clock = at(minutes(60));

  const backdated = await request("POST", url, { stageId: stage("Applied"), enteredAt: iso(-minutes(60)) });
  expect(labelOf(backdated)).toBe(copy.changes.partOf(copy.terms.stageHistoryEntry.title.one, "Acme · Backend engineer", "added"));
  const old = backdated.json().data.entries[1] as StageHistoryEntry;

  const redated = await request("PATCH", `${url}/${old.id}`, { enteredAt: iso(-minutes(30)) });
  expect(labelOf(redated)).toBe(copy.changes.changed(copy.terms.stageHistoryEntry.title.one, "Acme · Backend engineer"));

  const newest = await request("POST", url, { stageId: stage("Offer"), enteredAt: iso(minutes(1)) });
  expect(labelOf(newest)).toBe(copy.changes.nowIs(copy.terms.stage.title.one, "Acme · Backend engineer", "Offer"));

  const [top] = newest.json().data.entries as StageHistoryEntry[];
  const removed = await request("DELETE", `${url}/${top?.id}`);
  expect(labelOf(removed)).toBe(copy.changes.nowIs(copy.terms.stage.title.one, "Acme · Backend engineer", "Wishlist"));
  expect((await undo(removed.json().change.id)).json().undone.label).toBe(copy.changes.nowIs(copy.terms.stage.title.one, "Acme · Backend engineer", "Wishlist"));

  const [, second] = await entriesOf(created.id);
  const deleted = await request("DELETE", `${url}/${second?.id}`);
  expect(labelOf(deleted)).toBe(copy.changes.partOf(copy.terms.stageHistoryEntry.title.one, "Acme · Backend engineer", "deleted"));
});

test("a Stage change on the record names the Application by its role and Organization", async () => {
  const created = await application();
  const moved = await moveTo(created.id, "Applied", minutes(10));
  expect(moved.change.label).toBe(copy.changes.changed(copy.terms.stage.title.one, "Acme · Backend engineer"));
});

test("adding an entry ignores the grace window", async () => {
  const created = await application();
  const added = await request("POST", `/api/entities/applications/${created.id}/stage-history`, { stageId: stage("Applied"), enteredAt: iso(0) });
  expect(added.statusCode, added.body).toBe(200);
  expect(await entriesOf(created.id)).toHaveLength(2);
});

test("a date in the future is refused at its field", async () => {
  const created = await application();
  const response = await request("POST", `/api/entities/applications/${created.id}/stage-history`, { stageId: stage("Applied"), enteredAt: iso(minutes(2)) });
  expect(response.statusCode).toBe(400);
  expect(Object.keys(response.json().errors)).toEqual(["enteredAt"]);
});

test("a date a few seconds ahead, from a device whose clock runs fast, is kept as now", async () => {
  const created = await application("Applied");
  const [first] = await entriesOf(created.id);
  const edited = await request("PATCH", `/api/entities/applications/${created.id}/stage-history/${first?.id}`, { enteredAt: iso(5000) });
  expect(edited.statusCode, edited.body).toBe(200);
  expect(edited.json().data.record.values.applied).toBe(iso(0));
  expect(await history(created.id)).toEqual([{ stage: "Applied", at: iso(0) }]);
});

test("editing an entry so another becomes newest, or changing the newest's Stage, moves the Application with it", async () => {
  await graceMinutes(0);
  const created = await application();
  await moveTo(created.id, "Applied", minutes(10));
  const [newest, first] = await entriesOf(created.id);
  if (!newest || !first) throw new Error("no entries");
  clock = at(minutes(60));

  const restaged = await request("PATCH", `/api/entities/applications/${created.id}/stage-history/${newest.id}`, { stageId: stage("Offer") });
  expect(restaged.statusCode, restaged.body).toBe(200);
  expect(stages.find((option) => option.id === restaged.json().data.record.values.stage)?.name).toBe("Offer");

  const moved = await request("PATCH", `/api/entities/applications/${created.id}/stage-history/${first.id}`, { enteredAt: iso(minutes(20)) });
  expect(moved.statusCode, moved.body).toBe(200);
  expect(await currentStage(created.id)).toBe("Wishlist");
  expect(await history(created.id)).toEqual([
    { stage: "Wishlist", at: iso(minutes(20)) },
    { stage: "Offer", at: iso(minutes(10)) },
  ]);

  const unchanged = await request("PATCH", `/api/entities/applications/${created.id}/stage-history/${first.id}`, { enteredAt: iso(minutes(20)) });
  expect(unchanged.json().change).toBeNull();
});

test("deleting the newest entry puts the Application back; the last entry cannot be deleted", async () => {
  await graceMinutes(0);
  const created = await application();
  await moveTo(created.id, "Applied", minutes(10));
  const [newest, first] = await entriesOf(created.id);
  if (!newest || !first) throw new Error("no entries");

  const deleted = await request("DELETE", `/api/entities/applications/${created.id}/stage-history/${newest.id}`);
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect(deleted.json().data.entries).toHaveLength(1);
  expect(await currentStage(created.id)).toBe("Wishlist");

  const last = await request("DELETE", `/api/entities/applications/${created.id}/stage-history/${first.id}`);
  expect(last.statusCode).toBe(409);

  expect((await undo(deleted.json().change.id)).statusCode).toBe(200);
  expect(await currentStage(created.id)).toBe("Applied");
  expect(await entriesOf(created.id)).toHaveLength(2);
});

test("an entry of another Application, or one gone, is not found", async () => {
  const one = await application();
  const two = await application();
  const [entry] = await entriesOf(two.id);
  if (!entry) throw new Error("no entry");
  const response = await request("PATCH", `/api/entities/applications/${one.id}/stage-history/${entry.id}`, { stageId: stage("Applied") });
  expect(response.statusCode).toBe(404);
  expect(response.json()).toEqual({ message: entryGone });
  const notAnId = await request("DELETE", `/api/entities/applications/${one.id}/stage-history/not-an-id`);
  expect(notAnId.statusCode).toBe(404);
  expect(notAnId.json()).toEqual({ message: entryGone });
});

test("an entry write waits for a Stage save that holds the Stages, instead of deadlocking with it", async () => {
  const created = await application();
  const response = await whileHeld(
    testApp.database.db,
    (tx) => tx.select({ id: stageTable.id }).from(stageTable).orderBy(stageTable.id).for("update"),
    () => request("POST", `/api/entities/applications/${created.id}/stage-history`, { stageId: stage("Applied"), enteredAt: iso(-1000) }),
    (tx) => tx.update(applications).set({ updatedAt: sql`now()` }).where(eq(applications.id, created.id)),
  );
  expect(response.statusCode, response.body).toBe(200);
});

const appliedNow = async (id: string) => ((await request("GET", `/api/entities/applications/${id}`)).json() as EntityRecord).values.applied;

test("Applied is empty for an Application made in an open Stage, and the create time for one made past it", async () => {
  expect((await application()).values.applied).toBeNull();
  expect((await application("Applied")).values.applied).toBe(iso(0));
});

test("a move out of an open Stage sets Applied in the move's own answer; back to open empties it, and the next move sets a new date", async () => {
  const created = await application();
  expect((await moveTo(created.id, "Applied", minutes(60))).data.values.applied).toBe(iso(minutes(60)));
  expect((await moveTo(created.id, "Interviewing", minutes(120))).data.values.applied).toBe(iso(minutes(60)));
  expect((await moveTo(created.id, "Wishlist", minutes(180))).data.values.applied).toBeNull();
  expect((await moveTo(created.id, "Applied", minutes(240))).data.values.applied).toBe(iso(minutes(240)));
  expect(await appliedNow(created.id)).toBe(iso(minutes(240)));
});

test("a change inside the grace window keeps Applied, and going back to the open Stage there empties it", async () => {
  const created = await application();
  await moveTo(created.id, "Applied", minutes(60));
  expect((await moveTo(created.id, "Interviewing", minutes(61))).data.values.applied).toBe(iso(minutes(60)));
  expect((await moveTo(created.id, "Wishlist", minutes(62))).data.values.applied).toBeNull();
});

test("editing or deleting a history entry moves Applied with it", async () => {
  const created = await application();
  await moveTo(created.id, "Applied", minutes(60));
  await moveTo(created.id, "Interviewing", minutes(120));
  clock = at(minutes(180));
  const entry = (await entriesOf(created.id)).find((each) => each.stageId === stage("Applied")) as StageHistoryEntry;

  const edited = await request("PATCH", `/api/entities/applications/${created.id}/stage-history/${entry.id}`, { enteredAt: iso(minutes(30)) });
  expect(edited.statusCode, edited.body).toBe(200);
  expect(edited.json().data.record.values.applied).toBe(iso(minutes(30)));

  const deleted = await request("DELETE", `/api/entities/applications/${created.id}/stage-history/${entry.id}`, {});
  expect(deleted.statusCode, deleted.body).toBe(200);
  expect(deleted.json().data.record.values.applied).toBe(iso(minutes(120)));
});

test("a Stage made open stops counting as applied for every Application at once, and undo brings it back", async () => {
  const created = await application();
  await moveTo(created.id, "Applied", minutes(60));
  await moveTo(created.id, "Interviewing", minutes(120));
  const current: Option[] = (await request("GET", "/api/option-lists/stages")).json();

  const saved = await request("PUT", "/api/option-lists/stages", {
    options: current.map((option) => (option.id === stage("Applied") ? { ...option, extras: { ...option.extras, category: "open" } } : option)),
    deleted: [],
    replacements: {},
  });
  expect(saved.statusCode, saved.body).toBe(200);
  expect(await appliedNow(created.id)).toBe(iso(minutes(120)));

  expect((await undo(saved.json().change.id)).statusCode).toBe(200);
  expect(await appliedNow(created.id)).toBe(iso(minutes(60)));
});

test("undo and redo of a move take Applied back and forth", async () => {
  const created = await application();
  const moved = await moveTo(created.id, "Applied", minutes(60));
  expect((await undo(moved.change.id)).statusCode).toBe(200);
  expect(await appliedNow(created.id)).toBeNull();
  expect((await redo()).statusCode).toBe(200);
  expect(await appliedNow(created.id)).toBe(iso(minutes(60)));
});

test("a list reads each Application's own Applied from its own history", async () => {
  await graceMinutes(0);
  const never = await application();
  const straight = await application("Applied");
  const back = await application();
  await moveTo(back.id, "Applied", minutes(10));
  await moveTo(back.id, "Wishlist", minutes(20));
  await moveTo(back.id, "Interviewing", minutes(30));
  const onward = await application();
  await moveTo(onward.id, "Applied", minutes(40));
  await moveTo(onward.id, "Offer", minutes(50));

  const listed: EntityRecord[] = (await request("GET", "/api/entities/applications")).json();
  const appliedOf = (id: string) => listed.find((record) => record.id === id)?.values.applied;
  expect([never, straight, back, onward].map((record) => appliedOf(record.id))).toEqual([null, iso(0), iso(minutes(30)), iso(minutes(40))]);
});

test("the shared history read names each Stage once, however many entries hold it", async () => {
  await graceMinutes(0);
  const first = await application();
  const second = await application();
  for (const record of [first, second]) {
    await moveTo(record.id, "Applied", minutes(10));
    await moveTo(record.id, "Wishlist", minutes(20));
    await moveTo(record.id, "Applied", minutes(30));
  }

  const { entries, stages: named } = await stageHistories(applicationStageHistory)(testApp.database.db, [first.id, second.id], clock);
  expect(entries.get(first.id)).toHaveLength(4);
  const ids = named.map((option) => option.id);
  expect(ids.toSorted()).toEqual([stage("Wishlist"), stage("Applied")].toSorted());
});

test("reading the history checks the Application with one statement, not a whole record read", async () => {
  const { id } = await application("Applied");

  expect(await countStatements(() => request("GET", `/api/entities/applications/${id}/stage-history`))).toBe(2);
});
