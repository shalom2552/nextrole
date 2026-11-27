export const clockSkewMs = 60_000;

export const dayMs = 86_400_000;

export const quietAt = (touchedAt: number, quietDays: number) => touchedAt + quietDays * dayMs;

export const happenedBy = (now: Date) => new Date(now.getTime() + clockSkewMs);

export const hasHappened = (at: string, now: Date) => Date.parse(at) <= happenedBy(now).getTime();

export const happensAt = (at: string) => new Date(Date.parse(at) - clockSkewMs).toISOString();
