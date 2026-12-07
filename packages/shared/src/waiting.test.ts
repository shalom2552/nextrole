import { describe, expect, test } from "vitest";
import type { StageHistoryEntry } from "./stage-history.js";
import { hasHappened } from "./clock.js";
import { clearsFollowUp, type ThreadInteraction, type WaitingFacts, waitingCause, waitingNext, waitingState } from "./waiting.js";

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
const history = (...entries: StageHistoryEntry[]) => ({ stageId: entries.at(-1)?.stageId, entries, stages });
const inWishlist = history(entry(wishlist, "2026-11-01T09:00:00.000Z"));
const appliedOn = (at: string) => history(entry(wishlist, "2026-11-01T09:00:00.000Z"), entry(applied, at));

const said = (direction: ThreadInteraction["direction"], occurredAt: string, kind: ThreadInteraction["kind"] = "message"): ThreadInteraction => ({
  id: "0192f0a0-0000-7000-8000-000000000201",
  occurredAt,
  kind,
  direction,
});
const sent = (at: string) => said("outgoing", at);
const replied = (at: string) => said("incoming", at);

const application = (facts: Partial<WaitingFacts>) => waitingState({ now, quietDays, last: null, planned: false, followUp: null, stage: inWishlist, ...facts });
const contact = (facts: Partial<Omit<WaitingFacts, "stage">>) => waitingState({ now, quietDays, last: null, planned: false, followUp: null, ...facts });

describe("an Application", () => {
  test("in a won or lost Stage is Closed, whatever its Follow-up or Interactions say", () => {
    const due = { at: "2026-11-20T00:00:00.000Z" };
    expect(application({ stage: history(entry(applied, "2026-11-02T09:00:00.000Z"), entry(rejected, "2026-11-10T09:00:00.000Z")), followUp: due })).toBe("closed");
    expect(application({ stage: history(entry(accepted, "2026-11-10T09:00:00.000Z")), last: replied("2026-11-22T09:00:00.000Z") })).toBe("closed");
  });

  test("with a Follow-up that has come due is Follow-up Due, even when its last message is old", () => {
    expect(application({ followUp: { at: "2026-11-23T00:00:00.000Z" } })).toBe("followUpDue");
    expect(application({ followUp: { at: now.toISOString() } })).toBe("followUpDue");
    expect(application({ followUp: { at: "2026-11-01T00:00:00.000Z" }, last: sent("2026-11-01T09:00:00.000Z") })).toBe("followUpDue");
  });

  test("with a Follow-up still ahead is Waiting on Them, never Quiet and never Not Started", () => {
    const ahead = { at: "2026-11-26T00:00:00.000Z" };
    expect(application({ followUp: ahead })).toBe("waitingOnThem");
    expect(application({ followUp: ahead, last: replied("2026-11-21T09:00:00.000Z") })).toBe("waitingOnThem");
    expect(application({ followUp: ahead, last: sent("2026-11-01T09:00:00.000Z") })).toBe("waitingOnThem");
    expect(application({ followUp: { at: "2026-11-23T12:00:00.001Z" } })).toBe("waitingOnThem");
  });

  test("in an open Stage with nothing logged is Not Started", () => {
    expect(application({})).toBe("notStarted");
  });

  test("whose last Interaction is incoming is Waiting on Me, however old", () => {
    expect(application({ last: replied("2026-11-01T09:00:00.000Z") })).toBe("waitingOnMe");
      });

  test("whose last Interaction is a Call or Meeting is Waiting on Them, either way, then Quiet like a sent message", () => {
    for (const kind of ["call", "meeting"] as const) {
      for (const direction of ["incoming", "outgoing"] as const) {
        expect(application({ last: said(direction, "2026-11-21T09:00:00.000Z", kind) })).toBe("waitingOnThem");
        expect(application({ last: said(direction, "2026-11-15T11:00:00.000Z", kind) })).toBe("quiet");
        expect(contact({ last: said(direction, "2026-11-21T09:00:00.000Z", kind) })).toBe("waitingOnThem");
      }
    }
  });

  test("whose last Interaction is outgoing is Waiting on Them, then Quiet once more than the set days pass", () => {
    expect(application({ last: sent("2026-11-16T13:00:00.000Z") })).toBe("waitingOnThem");
    expect(application({ last: sent("2026-11-16T12:00:00.000Z") })).toBe("waitingOnThem");
    expect(application({ last: sent("2026-11-16T11:59:59.999Z") })).toBe("quiet");
    expect(application({ last: sent("2026-11-15T11:00:00.000Z") })).toBe("quiet");
  });

  test("goes Quiet on the days set", () => {
    const eightDaysAgo = sent("2026-11-15T12:00:00.000Z");
    expect(application({ last: eightDaysAgo })).toBe("quiet");
    expect(application({ last: eightDaysAgo, quietDays: 10 })).toBe("waitingOnThem");
    expect(application({ last: sent("2026-11-21T12:00:00.000Z"), quietDays: 1 })).toBe("quiet");
  });

  test("past the open Stages with nothing logged reads applying as an outgoing touch", () => {
    expect(application({ stage: appliedOn("2026-11-20T09:00:00.000Z") })).toBe("waitingOnThem");
    expect(application({ stage: appliedOn("2026-11-10T09:00:00.000Z") })).toBe("quiet");
  });

  test("reads its latest Stage change, not the day it applied", () => {
    const moved = history(entry(applied, "2026-11-10T09:00:00.000Z"), entry(interviewing, "2026-11-20T09:00:00.000Z"));
    expect(application({ stage: moved })).toBe("waitingOnThem");
    expect(application({ stage: moved, now: new Date("2026-11-28T09:00:00.001Z") })).toBe("quiet");
  });

  test("weighs its latest Stage change against its last Interaction, the later one deciding", () => {
    const movedOn = (at: string) => history(entry(applied, "2026-11-10T09:00:00.000Z"), entry(interviewing, at));
    expect(application({ stage: movedOn("2026-11-20T09:00:00.000Z"), last: replied("2026-11-21T09:00:00.000Z") })).toBe("waitingOnMe");
    expect(application({ stage: movedOn("2026-11-22T09:00:00.000Z"), last: replied("2026-11-21T09:00:00.000Z") })).toBe("waitingOnThem");
    expect(application({ stage: movedOn("2026-11-21T09:00:00.000Z"), last: replied("2026-11-21T09:00:00.000Z") })).toBe("waitingOnMe");
    expect(application({ stage: movedOn("2026-11-20T09:00:00.000Z"), last: sent("2026-11-01T09:00:00.000Z") })).toBe("waitingOnThem");
  });

  test("moved back to an open Stage stops counting Stage changes", () => {
    const back = history(entry(wishlist, "2026-10-01T09:00:00.000Z"), entry(applied, "2026-11-20T09:00:00.000Z"), entry(wishlist, "2026-11-22T09:00:00.000Z"));
    expect(application({ stage: back })).toBe("notStarted");
    expect(application({ stage: back, last: sent("2026-11-01T09:00:00.000Z") })).toBe("quiet");
  });

  test("reads Closed from its own Stage, and when it moved from the newest history entry, in any order", () => {
    const entries = [entry(interviewing, "2026-11-20T09:00:00.000Z"), entry(wishlist, "2026-11-01T09:00:00.000Z"), entry(applied, "2026-11-05T09:00:00.000Z")];
    expect(application({ stage: { stageId: interviewing, entries, stages } })).toBe("waitingOnThem");
    expect(application({ stage: { stageId: rejected, entries, stages } })).toBe("closed");
  });

  test("reads the Stage category, never the Stage's name", () => {
    const renamed = [{ id: rejected, extras: { category: "active" } }, ...stages.filter((one) => one.id !== rejected)];
    expect(application({ stage: { stageId: rejected, entries: [entry(rejected, "2026-11-20T09:00:00.000Z")], stages: renamed } })).toBe("waitingOnThem");
  });

  test("with a planned Interaction never reads Quiet, and reads Waiting on Them where it would", () => {
    expect(application({ last: sent("2026-11-01T09:00:00.000Z"), planned: true })).toBe("waitingOnThem");
    expect(application({ stage: appliedOn("2026-11-10T09:00:00.000Z"), planned: true })).toBe("waitingOnThem");
  });

  test("with a planned Interaction keeps Not Started, Waiting on Me, a Follow-Up and Closed as they are", () => {
    expect(application({ planned: true })).toBe("notStarted");
    expect(application({ last: replied("2026-11-01T09:00:00.000Z"), planned: true })).toBe("waitingOnMe");
    expect(application({ followUp: { at: "2026-11-20T00:00:00.000Z" }, planned: true })).toBe("followUpDue");
    expect(application({ stage: history(entry(rejected, "2026-11-10T09:00:00.000Z")), planned: true })).toBe("closed");
  });
});

describe("a Contact", () => {
  test("with no Interactions and no Follow-up has no state", () => {
    expect(contact({})).toBeNull();
  });

  test("with only planned Interactions is Waiting on Them", () => {
    expect(contact({ planned: true })).toBe("waitingOnThem");
  });

  test("with a planned Interaction never reads Quiet, and keeps Waiting on Me", () => {
    expect(contact({ last: sent("2026-11-01T09:00:00.000Z"), planned: true })).toBe("waitingOnThem");
    expect(contact({ last: replied("2026-11-01T09:00:00.000Z"), planned: true })).toBe("waitingOnMe");
  });

  test("with a Follow-up and nothing logged follows the Follow-up", () => {
    expect(contact({ followUp: { at: "2026-11-26T00:00:00.000Z" } })).toBe("waitingOnThem");
    expect(contact({ followUp: { at: "2026-11-23T00:00:00.000Z" } })).toBe("followUpDue");
  });

  test("reads every Interaction given, with no Stage and never Closed or Not Started", () => {
    expect(contact({ last: replied("2026-11-21T09:00:00.000Z") })).toBe("waitingOnMe");
    expect(contact({ last: sent("2026-11-20T09:00:00.000Z") })).toBe("waitingOnThem");
    expect(contact({ last: sent("2026-11-01T09:00:00.000Z") })).toBe("quiet");
  });
});

describe("a Contact gone dormant", () => {
  const thirtySevenDaysAgo = "2026-10-17T12:00:00.000Z";
  const justAfter = "2026-10-17T12:00:00.001Z";

  test("with nothing logged for Quiet After plus 30 days has no state, an instant earlier it is Quiet", () => {
    expect(contact({ last: sent(thirtySevenDaysAgo) })).toBeNull();
    expect(contact({ last: sent(justAfter) })).toBe("quiet");
    expect(contact({ last: sent("2026-07-01T09:00:00.000Z") })).toBeNull();
  });

  test("stops waiting on me too", () => {
    expect(contact({ last: replied(justAfter) })).toBe("waitingOnMe");
    expect(contact({ last: replied(thirtySevenDaysAgo) })).toBeNull();
  });

  test("moves with Quiet After", () => {
    expect(contact({ quietDays: 1, last: sent("2026-10-23T12:00:00.000Z") })).toBeNull();
    expect(contact({ quietDays: 1, last: sent("2026-10-23T12:00:00.001Z") })).toBe("quiet");
    expect(contact({ quietDays: 60, last: sent("2026-08-25T12:00:00.000Z") })).toBeNull();
    expect(contact({ quietDays: 60, last: sent("2026-08-25T12:00:00.001Z") })).toBe("quiet");
  });

  test("still shows a Follow-Up and a planned Interaction", () => {
    const old = replied("2026-07-01T09:00:00.000Z");
    expect(contact({ last: old, followUp: { at: "2026-11-22T00:00:00.000Z" } })).toBe("followUpDue");
    expect(contact({ last: old, followUp: { at: "2026-11-26T00:00:00.000Z" } })).toBe("waitingOnThem");
    expect(contact({ last: old, planned: true })).toBe("waitingOnThem");
  });

  test("never happens to an Application, which has Closed instead", () => {
    const stage = history(entry(applied, "2026-06-01T09:00:00.000Z"));
    expect(application({ stage, last: sent("2026-07-01T09:00:00.000Z") })).toBe("quiet");
    expect(application({ stage, last: replied("2026-07-01T09:00:00.000Z") })).toBe("waitingOnMe");
    expect(application({ stage })).toBe("quiet");
  });
});

describe("an Interaction has happened", () => {
  test("once its time has passed, or when it is at most a minute ahead, for a clock that runs fast", () => {
    expect(hasHappened("2026-11-23T11:00:00.000Z", now)).toBe(true);
    expect(hasHappened("2026-11-23T12:01:00.000Z", now)).toBe(true);
    expect(hasHappened("2026-11-23T12:01:00.001Z", now)).toBe(false);
  });
});

describe("a log clears a Follow-Up", () => {
  test("when it is not planned and nothing else in the thread is logged after it", () => {
    expect(clearsFollowUp("2026-11-23T12:00:00.000Z", now, null)).toBe(true);
    expect(clearsFollowUp("2026-11-20T09:00:00.000Z", now, "2026-11-20T09:00:00.000Z")).toBe(true);
    expect(clearsFollowUp("2026-11-23T12:00:30.000Z", now, null)).toBe(true);
    expect(clearsFollowUp("2026-11-23T12:01:00.001Z", now, null)).toBe(false);
    expect(clearsFollowUp("2026-11-18T09:00:00.000Z", now, "2026-11-20T09:00:00.000Z")).toBe(false);
  });
});

describe("the cause of a Waiting state", () => {
  const causeOf = (facts: Partial<WaitingFacts>) => {
    const full = { now, quietDays, last: null, planned: false, followUp: null, ...facts };
    return waitingCause(full, waitingState(full));
  };

  test("of Follow-Up Due is the Follow-Up's date", () => {
    expect(causeOf({ followUp: { at: "2026-11-20T00:00:00.000Z" }, last: replied("2026-11-21T09:00:00.000Z") })).toEqual({ at: "2026-11-20T00:00:00.000Z", interaction: null });
  });

  test("of Waiting on Me is the incoming Interaction", () => {
    expect(causeOf({ last: replied("2026-11-21T09:00:00.000Z") })).toEqual({ at: "2026-11-21T09:00:00.000Z", interaction: said("incoming", "").id });
  });

  test("of Quiet is the last touch, an outgoing Interaction or a move out of an open Stage", () => {
    expect(causeOf({ last: sent("2026-11-01T09:00:00.000Z") })).toEqual({ at: "2026-11-01T09:00:00.000Z", interaction: said("outgoing", "").id });
    expect(causeOf({ stage: appliedOn("2026-11-10T09:00:00.000Z"), last: sent("2026-11-01T09:00:00.000Z") })).toEqual({ at: "2026-11-10T09:00:00.000Z", interaction: null });
  });

  test("is none for the states nobody is told about", () => {
    expect(causeOf({ last: sent("2026-11-20T09:00:00.000Z") })).toBeNull();
    expect(causeOf({ stage: inWishlist })).toBeNull();
    expect(causeOf({})).toBeNull();
    expect(causeOf({ followUp: { at: "2026-11-26T00:00:00.000Z" } })).toBeNull();
  });
});

describe("the next change of Waiting", () => {
  const nextOf = (facts: Partial<WaitingFacts>, nextPlanned: string | null = null) =>
    waitingNext({ now, quietDays, last: null, planned: nextPlanned !== null, followUp: null, ...facts }, nextPlanned);

  test("is when a Follow-Up comes due", () => {
    expect(nextOf({ followUp: { at: "2026-11-26T00:00:00.000Z" }, last: sent("2026-11-01T09:00:00.000Z") })).toBe("2026-11-26T00:00:00.000Z");
  });

  test("is the instant a thread goes Quiet", () => {
    expect(nextOf({ last: sent("2026-11-20T09:00:00.000Z") })).toBe("2026-11-27T09:00:00.001Z");
    expect(nextOf({ stage: appliedOn("2026-11-20T09:00:00.000Z") })).toBe("2026-11-27T09:00:00.001Z");
  });

  test("is the instant a Contact goes dormant", () => {
    expect(nextOf({ last: sent("2026-11-01T09:00:00.000Z") })).toBe("2026-12-08T09:00:00.000Z");
    expect(nextOf({ last: replied("2026-11-01T09:00:00.000Z") })).toBe("2026-12-08T09:00:00.000Z");
  });

  test("is when a planned Interaction happens, a minute early for a fast clock", () => {
    expect(nextOf({ last: sent("2026-11-01T09:00:00.000Z") }, "2026-11-24T10:00:00.000Z")).toBe("2026-11-24T09:59:00.000Z");
  });

  test("is none when nothing changes with time", () => {
    expect(nextOf({})).toBeNull();
    expect(nextOf({ followUp: { at: "2026-11-20T00:00:00.000Z" } })).toBeNull();
    expect(nextOf({ stage: inWishlist })).toBeNull();
    expect(nextOf({ stage: appliedOn("2026-11-01T09:00:00.000Z"), last: replied("2026-11-02T09:00:00.000Z") })).toBeNull();
  });
});
