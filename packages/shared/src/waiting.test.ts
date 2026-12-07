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

const logged = (occurredAt: string): ThreadInteraction => ({ id: "0192f0a0-0000-7000-8000-000000000201", occurredAt });

const application = (facts: Partial<WaitingFacts>) => waitingState({ now, quietDays, last: null, planned: false, followUp: null, stage: inWishlist, ...facts });
const contact = (facts: Partial<Omit<WaitingFacts, "stage">>) => waitingState({ now, quietDays, last: null, planned: false, followUp: null, ...facts });

describe("an Application", () => {
  test("in a won or lost Stage has no state, whatever its Follow-Up or Interactions say", () => {
    const due = { at: "2026-11-20T00:00:00.000Z" };
    expect(application({ stage: history(entry(applied, "2026-11-02T09:00:00.000Z"), entry(rejected, "2026-11-10T09:00:00.000Z")), followUp: due })).toBeNull();
    expect(application({ stage: history(entry(accepted, "2026-10-10T09:00:00.000Z")), last: logged("2026-10-22T09:00:00.000Z") })).toBeNull();
  });

  test("with a Follow-Up that has come due is Follow-Up Due, even when its last Interaction is old", () => {
    expect(application({ followUp: { at: "2026-11-23T00:00:00.000Z" } })).toBe("followUpDue");
    expect(application({ followUp: { at: now.toISOString() } })).toBe("followUpDue");
    expect(application({ followUp: { at: "2026-11-01T00:00:00.000Z" }, last: logged("2026-11-01T09:00:00.000Z") })).toBe("followUpDue");
  });

  test("with a Follow-Up still ahead has no state and never goes Quiet", () => {
    const ahead = { at: "2026-11-26T00:00:00.000Z" };
    expect(application({ followUp: ahead })).toBeNull();
    expect(application({ followUp: ahead, last: logged("2026-11-01T09:00:00.000Z") })).toBeNull();
    expect(application({ followUp: { at: "2026-11-23T12:00:00.001Z" } })).toBeNull();
  });

  test("in an open Stage with nothing logged has no state", () => {
    expect(application({})).toBeNull();
  });

  test("goes Quiet once more than the set days pass since its last Interaction, whoever spoke", () => {
    expect(application({ last: logged("2026-11-16T13:00:00.000Z") })).toBeNull();
    expect(application({ last: logged("2026-11-16T12:00:00.000Z") })).toBeNull();
    expect(application({ last: logged("2026-11-16T11:59:59.999Z") })).toBe("quiet");
    expect(application({ last: logged("2026-07-01T09:00:00.000Z") })).toBe("quiet");
  });

  test("goes Quiet on the days set", () => {
    const eightDaysAgo = logged("2026-11-15T12:00:00.000Z");
    expect(application({ last: eightDaysAgo })).toBe("quiet");
    expect(application({ last: eightDaysAgo, quietDays: 10 })).toBeNull();
    expect(application({ last: logged("2026-11-21T12:00:00.000Z"), quietDays: 1 })).toBe("quiet");
  });

  test("past the open Stages with nothing logged counts its latest Stage change as activity", () => {
    expect(application({ stage: appliedOn("2026-11-20T09:00:00.000Z") })).toBeNull();
    expect(application({ stage: appliedOn("2026-11-10T09:00:00.000Z") })).toBe("quiet");
    const moved = history(entry(applied, "2026-11-10T09:00:00.000Z"), entry(interviewing, "2026-11-20T09:00:00.000Z"));
    expect(application({ stage: moved })).toBeNull();
    expect(application({ stage: moved, now: new Date("2026-11-28T09:00:00.001Z") })).toBe("quiet");
  });

  test("weighs its latest Stage change against its last Interaction, the later one counting", () => {
    const movedOn = (at: string) => history(entry(applied, "2026-11-01T09:00:00.000Z"), entry(interviewing, at));
    expect(application({ stage: movedOn("2026-11-20T09:00:00.000Z"), last: logged("2026-11-01T09:00:00.000Z") })).toBeNull();
    expect(application({ stage: movedOn("2026-11-02T09:00:00.000Z"), last: logged("2026-11-20T09:00:00.000Z") })).toBeNull();
    expect(application({ stage: movedOn("2026-11-02T09:00:00.000Z"), last: logged("2026-11-03T09:00:00.000Z") })).toBe("quiet");
  });

  test("moved back to an open Stage stops counting Stage changes", () => {
    const back = history(entry(wishlist, "2026-10-01T09:00:00.000Z"), entry(applied, "2026-11-01T09:00:00.000Z"), entry(wishlist, "2026-11-02T09:00:00.000Z"));
    expect(application({ stage: back })).toBeNull();
    expect(application({ stage: back, last: logged("2026-11-01T09:00:00.000Z") })).toBe("quiet");
  });

  test("reads the Stage category, never the Stage's name", () => {
    const renamed = [{ id: rejected, extras: { category: "active" } }, ...stages.filter((one) => one.id !== rejected)];
    expect(application({ stage: { stageId: rejected, entries: [entry(rejected, "2026-11-01T09:00:00.000Z")], stages: renamed } })).toBe("quiet");
  });

  test("with a planned Interaction never goes Quiet, and keeps a due Follow-Up", () => {
    expect(application({ last: logged("2026-11-01T09:00:00.000Z"), planned: true })).toBeNull();
    expect(application({ stage: appliedOn("2026-11-10T09:00:00.000Z"), planned: true })).toBeNull();
    expect(application({ followUp: { at: "2026-11-20T00:00:00.000Z" }, planned: true })).toBe("followUpDue");
  });
});

describe("a Contact", () => {
  test("never goes Quiet, however old its last Interaction", () => {
    expect(contact({})).toBeNull();
    expect(contact({ last: logged("2026-11-01T09:00:00.000Z") })).toBeNull();
    expect(contact({ last: logged("2026-07-01T09:00:00.000Z") })).toBeNull();
    expect(contact({ planned: true })).toBeNull();
  });

  test("shows only a Follow-Up that has come due", () => {
    expect(contact({ followUp: { at: "2026-11-26T00:00:00.000Z" } })).toBeNull();
    expect(contact({ followUp: { at: "2026-11-23T00:00:00.000Z" }, last: logged("2026-07-01T09:00:00.000Z") })).toBe("followUpDue");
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

describe("the cause of a state", () => {
  const causeOf = (facts: Partial<WaitingFacts>) => {
    const full = { now, quietDays, last: null, planned: false, followUp: null, stage: inWishlist, ...facts };
    return waitingCause(full, waitingState(full));
  };

  test("of Follow-Up Due is the Follow-Up's date", () => {
    expect(causeOf({ followUp: { at: "2026-11-20T00:00:00.000Z" }, last: logged("2026-11-21T09:00:00.000Z") })).toEqual({ at: "2026-11-20T00:00:00.000Z", interaction: null });
  });

  test("of Quiet is the last activity, an Interaction or a move out of an open Stage", () => {
    expect(causeOf({ last: logged("2026-11-01T09:00:00.000Z") })).toEqual({ at: "2026-11-01T09:00:00.000Z", interaction: logged("").id });
    expect(causeOf({ stage: appliedOn("2026-11-10T09:00:00.000Z"), last: logged("2026-11-01T09:00:00.000Z") })).toEqual({ at: "2026-11-10T09:00:00.000Z", interaction: null });
  });

  test("is none when there is no state", () => {
    expect(causeOf({ last: logged("2026-11-20T09:00:00.000Z") })).toBeNull();
    expect(causeOf({})).toBeNull();
    expect(causeOf({ followUp: { at: "2026-11-26T00:00:00.000Z" } })).toBeNull();
  });
});

describe("the next change of state", () => {
  const nextOf = (facts: Partial<WaitingFacts>, nextPlanned: string | null = null) =>
    waitingNext({ now, quietDays, last: null, planned: nextPlanned !== null, followUp: null, stage: inWishlist, ...facts }, nextPlanned);

  test("is when a Follow-Up comes due", () => {
    expect(nextOf({ followUp: { at: "2026-11-26T00:00:00.000Z" }, last: logged("2026-11-01T09:00:00.000Z") })).toBe("2026-11-26T00:00:00.000Z");
  });

  test("is the instant an Application goes Quiet", () => {
    expect(nextOf({ last: logged("2026-11-20T09:00:00.000Z") })).toBe("2026-11-27T09:00:00.001Z");
    expect(nextOf({ stage: appliedOn("2026-11-20T09:00:00.000Z") })).toBe("2026-11-27T09:00:00.001Z");
  });

  test("is when a planned Interaction happens, a minute early for a fast clock", () => {
    expect(nextOf({ last: logged("2026-11-01T09:00:00.000Z") }, "2026-11-24T10:00:00.000Z")).toBe("2026-11-24T09:59:00.000Z");
  });

  test("is none when nothing changes with time", () => {
    expect(nextOf({})).toBeNull();
    expect(nextOf({ followUp: { at: "2026-11-20T00:00:00.000Z" } })).toBeNull();
    expect(nextOf({ last: logged("2026-11-01T09:00:00.000Z") })).toBeNull();
    expect(waitingNext({ now, quietDays, last: logged("2026-11-20T09:00:00.000Z"), planned: false, followUp: null }, null)).toBeNull();
  });
});
