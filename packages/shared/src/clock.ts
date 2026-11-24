export const clockSkewMs = 60_000;

export const happenedBy = (now: Date) => new Date(now.getTime() + clockSkewMs);

export const hasHappened = (at: string, now: Date) => Date.parse(at) <= happenedBy(now).getTime();
