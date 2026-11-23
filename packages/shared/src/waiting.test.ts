import { describe, expect, test } from "vitest";
import type { StageHistoryEntry } from "./stage-history.js";
import { clearsFollowUp, type ThreadInteraction, type WaitingFacts, waitingState } from "./waiting.js";

const now = new Date("2026-11-23T12:00:00.000Z");
const quietDays = 7;

const wishlist = "0192f0a0-0000-7000-8000-00000000000a";
const applied = "0192f0a0-0000-7000-8000-00000000000b";
const interviewing = "0192f0a0-0000-7000-8000-00000000000c";
const rejected = "0192f0a0-0000-7000-8000-00000000000d";
const accepted = "0192f0a0-0000-7000-8000-00000000000e";
const stage = (id: string, category: string) => ({ id, extras: { category } });
const stages = [stage(wishlist, "open"), stage(applied, "active"), stage(interviewing, "active"), stage(rejected, "lost"), stage(accepted, "won")];

let nextId = 0;
const entry = (stageId: string, enteredAt: string): StageHistoryEntry => {
  nextId += 1;
  return { id: `0192f0a0-0000-7000-8000-0000000001${String(nextId).padStart(2, "0")}`, stageId, enteredAt };
};
const history = (...entries: StageHistoryEntry[]) => ({ entries, stages });
const inWishlist = history(entry(wishlist, "2026-11-01T09:00:00.000Z"));
const appliedOn = (at: string) => history(entry(wishlist, "2026-11-01T09:00:00.000Z"), entry(applied, at));

const said = (direction: ThreadInteraction["direction"], occurredAt: string, id = "0192f0a0-0000-7000-8000-000000000201"): ThreadInteraction => ({
  id,
  occurredAt,
  direction,
});
const sent = (at: string, id?: string) => said("outgoing", at, id);
const replied = (at: string, id?: string) => said("incoming", at, id);

const application = (facts: Partial<WaitingFacts>) => waitingState({ now, quietDays, interactions: [], followUp: null, stageHistory: inWishlist, ...facts });
const contact = (facts: Partial<Omit<WaitingFacts, "stageHistory">>) => waitingState({ now, quietDays, interactions: [], followUp: null, ...facts });

describe("an Application", () => {
  test("in a won or lost Stage is Closed, whatever its Follow-up or Interactions say", () => {
    const due = { at: "2026-11-20T00:00:00.000Z" };
    expect(application({ stageHistory: history(entry(applied, "2026-11-02T09:00:00.000Z"), entry(rejected, "2026-11-10T09:00:00.000Z")), followUp: due })).toBe("closed");
    expect(application({ stageHistory: history(entry(accepted, "2026-11-10T09:00:00.000Z")), interactions: [replied("2026-11-22T09:00:00.000Z")] })).toBe("closed");
  });

  test("with a Follow-up that has come due is Follow-up Due, even when its last message is old", () => {
    expect(application({ followUp: { at: "2026-11-23T00:00:00.000Z" } })).toBe("followUpDue");
    expect(application({ followUp: { at: now.toISOString() } })).toBe("followUpDue");
    expect(application({ followUp: { at: "2026-11-01T00:00:00.000Z" }, interactions: [sent("2026-11-01T09:00:00.000Z")] })).toBe("followUpDue");
  });

  test("with a Follow-up still ahead is Waiting on Them, never Quiet and never Not Started", () => {
    const ahead = { at: "2026-11-26T00:00:00.000Z" };
    expect(application({ followUp: ahead })).toBe("waitingOnThem");
    expect(application({ followUp: ahead, interactions: [replied("2026-11-21T09:00:00.000Z")] })).toBe("waitingOnThem");
    expect(application({ followUp: ahead, interactions: [sent("2026-11-01T09:00:00.000Z")] })).toBe("waitingOnThem");
    expect(application({ followUp: { at: "2026-11-23T12:00:00.001Z" } })).toBe("waitingOnThem");
  });

  test("in an open Stage with nothing logged is Not Started", () => {
    expect(application({})).toBe("notStarted");
  });

  test("whose last Interaction is incoming is Waiting on Me, however old", () => {
    expect(application({ interactions: [replied("2026-11-01T09:00:00.000Z")] })).toBe("waitingOnMe");
    expect(application({ interactions: [sent("2026-10-20T09:00:00.000Z"), replied("2026-11-22T09:00:00.000Z")] })).toBe("waitingOnMe");
  });

  test("whose last Interaction is outgoing is Waiting on Them, then Quiet once more than the set days pass", () => {
    expect(application({ interactions: [sent("2026-11-16T13:00:00.000Z")] })).toBe("waitingOnThem");
    expect(application({ interactions: [sent("2026-11-16T12:00:00.000Z")] })).toBe("waitingOnThem");
    expect(application({ interactions: [sent("2026-11-16T11:59:59.999Z")] })).toBe("quiet");
    expect(application({ interactions: [sent("2026-11-15T11:00:00.000Z")] })).toBe("quiet");
  });

  test("goes Quiet on the days set", () => {
    const eightDaysAgo = [sent("2026-11-15T12:00:00.000Z")];
    expect(application({ interactions: eightDaysAgo })).toBe("quiet");
    expect(application({ interactions: eightDaysAgo, quietDays: 10 })).toBe("waitingOnThem");
    expect(application({ interactions: [sent("2026-11-21T12:00:00.000Z")], quietDays: 1 })).toBe("quiet");
  });

  test("past the open Stages with nothing logged reads applying as an outgoing touch", () => {
    expect(application({ stageHistory: appliedOn("2026-11-20T09:00:00.000Z") })).toBe("waitingOnThem");
    expect(application({ stageHistory: appliedOn("2026-11-10T09:00:00.000Z") })).toBe("quiet");
  });

  test("reads its latest Stage change, not the day it applied", () => {
    const moved = history(entry(applied, "2026-11-10T09:00:00.000Z"), entry(interviewing, "2026-11-20T09:00:00.000Z"));
    expect(application({ stageHistory: moved })).toBe("waitingOnThem");
    expect(application({ stageHistory: moved, now: new Date("2026-11-28T09:00:00.001Z") })).toBe("quiet");
  });

  test("weighs its latest Stage change against its last Interaction, the later one deciding", () => {
    const movedOn = (at: string) => history(entry(applied, "2026-11-10T09:00:00.000Z"), entry(interviewing, at));
    expect(application({ stageHistory: movedOn("2026-11-20T09:00:00.000Z"), interactions: [replied("2026-11-21T09:00:00.000Z")] })).toBe("waitingOnMe");
    expect(application({ stageHistory: movedOn("2026-11-22T09:00:00.000Z"), interactions: [replied("2026-11-21T09:00:00.000Z")] })).toBe("waitingOnThem");
    expect(application({ stageHistory: movedOn("2026-11-21T09:00:00.000Z"), interactions: [replied("2026-11-21T09:00:00.000Z")] })).toBe("waitingOnMe");
    expect(application({ stageHistory: movedOn("2026-11-20T09:00:00.000Z"), interactions: [sent("2026-11-01T09:00:00.000Z")] })).toBe("waitingOnThem");
  });

  test("moved back to an open Stage stops counting Stage changes", () => {
    const back = history(entry(wishlist, "2026-10-01T09:00:00.000Z"), entry(applied, "2026-11-20T09:00:00.000Z"), entry(wishlist, "2026-11-22T09:00:00.000Z"));
    expect(application({ stageHistory: back })).toBe("notStarted");
    expect(application({ stageHistory: back, interactions: [sent("2026-11-01T09:00:00.000Z")] })).toBe("quiet");
  });

  test("reads its Stage from the newest history entry, in any order", () => {
    const shuffled = history(entry(rejected, "2026-11-20T09:00:00.000Z"), entry(wishlist, "2026-11-01T09:00:00.000Z"), entry(applied, "2026-11-05T09:00:00.000Z"));
    expect(application({ stageHistory: shuffled })).toBe("closed");
  });

  test("reads the Stage category, never the Stage's name", () => {
    const renamed = [{ id: rejected, extras: { category: "active" } }, ...stages.filter((one) => one.id !== rejected)];
    expect(application({ stageHistory: { entries: [entry(rejected, "2026-11-20T09:00:00.000Z")], stages: renamed } })).toBe("waitingOnThem");
  });

  test("leaves out a planned Interaction until its time passes", () => {
    const call = [sent("2026-11-25T15:00:00.000Z")];
    expect(application({ interactions: call })).toBe("notStarted");
    expect(application({ interactions: call, now: new Date("2026-11-25T15:00:00.000Z") })).toBe("waitingOnThem");
    expect(application({ interactions: [replied("2026-11-20T09:00:00.000Z"), ...call] })).toBe("waitingOnMe");
  });

  test("breaks a tie between Interactions at the same moment by the newest id, in any order", () => {
    const at = "2026-11-22T09:00:00.000Z";
    const older = "0192f0a0-0000-7000-8000-000000000301";
    const newer = "0192f0a0-0000-7000-8000-000000000302";
    expect(application({ interactions: [sent(at, older), replied(at, newer)] })).toBe("waitingOnMe");
    expect(application({ interactions: [replied(at, newer), sent(at, older)] })).toBe("waitingOnMe");
    expect(application({ interactions: [replied(at, older), sent(at, newer)] })).toBe("waitingOnThem");
  });
});

describe("a Contact", () => {
  test("with no Interactions and no Follow-up has no state", () => {
    expect(contact({})).toBeNull();
  });

  test("with only planned Interactions has no state until one takes place", () => {
    expect(contact({ interactions: [sent("2026-11-25T15:00:00.000Z")] })).toBeNull();
    expect(contact({ interactions: [sent("2026-11-25T15:00:00.000Z")], now: new Date("2026-11-25T16:00:00.000Z") })).toBe("waitingOnThem");
  });

  test("with a Follow-up and nothing logged follows the Follow-up", () => {
    expect(contact({ followUp: { at: "2026-11-26T00:00:00.000Z" } })).toBe("waitingOnThem");
    expect(contact({ followUp: { at: "2026-11-23T00:00:00.000Z" } })).toBe("followUpDue");
  });

  test("reads every Interaction given, with no Stage and never Closed or Not Started", () => {
    expect(contact({ interactions: [replied("2026-11-21T09:00:00.000Z")] })).toBe("waitingOnMe");
    expect(contact({ interactions: [sent("2026-11-20T09:00:00.000Z")] })).toBe("waitingOnThem");
    expect(contact({ interactions: [sent("2026-11-01T09:00:00.000Z")] })).toBe("quiet");
  });
});

describe("a log clears a Follow-Up", () => {
  test("when it is not planned and nothing else in the thread is logged after it", () => {
    expect(clearsFollowUp("2026-11-23T12:00:00.000Z", now, null)).toBe(true);
    expect(clearsFollowUp("2026-11-20T09:00:00.000Z", now, "2026-11-20T09:00:00.000Z")).toBe(true);
    expect(clearsFollowUp("2026-11-23T12:00:00.001Z", now, null)).toBe(false);
    expect(clearsFollowUp("2026-11-18T09:00:00.000Z", now, "2026-11-20T09:00:00.000Z")).toBe(false);
  });
});
