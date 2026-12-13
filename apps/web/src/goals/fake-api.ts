import { copy, goalNameTaken, type GoalWeek, goalWeekPath, type HandGoal, handGoalsPath, parseHandGoalCreate, parseHandGoalPatch, settingDefaults, weekOf, type WeekStart } from "@nextrole/shared";
import { type Mock, vi } from "vitest";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

interface Change {
  id: string;
  restore: () => void;
}

export interface FakeGoalsApi {
  fetch: Mock<Fetch>;
  goals: HandGoal[];
  ticks: { goalId: string; day: string }[];
  writes: { method: string; url: string; body: unknown }[];
  week: Omit<GoalWeek, "from" | "to" | "hand">;
}

const refused = (message: string, status: number) => Response.json({ message }, { status });

export function fakeGoalsApi({ goals = [], today, settings: own = {}, fallback }: { goals?: HandGoal[]; today: string; settings?: Record<string, unknown>; fallback?: Fetch }): FakeGoalsApi {
  const journal: Change[] = [];
  let next = 1;
  const record = (label: string, data: unknown, restore: () => void) => {
    const change = { id: `goal-change-${next++}`, restore };
    journal.push(change);
    return Response.json({ data, change: { id: change.id, label } });
  };
  const settings: Record<string, unknown> = { ...settingDefaults, ...own };
  const taken = (name: string, own?: string) => api.goals.some((goal) => goal.id !== own && goal.name.toLowerCase() === name.toLowerCase());

  const api: FakeGoalsApi = {
    goals: structuredClone(goals),
    ticks: [],
    writes: [],
    week: { counts: { applied: 0, messagesSent: 0, callsHeld: 0, peopleAdded: 0 }, repliesReceived: 0, tasks: { done: 0, total: 0 } },
    fetch: vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      const [path = "", search = ""] = url.split("?");
      if (method !== "GET") api.writes.push({ method, url, body });
      if (path === "/api/settings" && method === "GET") return Response.json(settings);
      if (path === goalWeekPath) {
        const query = new URLSearchParams(search);
        const { from, to } = weekOf(query.get("day") ?? today, (query.get("weekStart") ?? "monday") as WeekStart);
        const hand = api.goals.map((goal) => ({ ...goal, count: api.ticks.filter((tick) => tick.goalId === goal.id && tick.day >= from && tick.day <= to).length }));
        return Response.json({ from, to, hand, ...api.week } satisfies GoalWeek);
      }
      if (path === handGoalsPath && method === "GET") return Response.json(api.goals);
      if (path === handGoalsPath && method === "POST") {
        const draft = parseHandGoalCreate(body);
        if (!draft.ok) return refused(draft.message, 400);
        if (taken(draft.value.name)) return refused(goalNameTaken, 409);
        const goal = { id: `goal-${next++}`, name: draft.value.name, number: 1, on: true };
        api.goals.push(goal);
        return record("added", goal, () => {
          api.goals = api.goals.filter((each) => each.id !== goal.id);
        });
      }
      const match = path.match(/^\/api\/goals\/([^/]+)(\/ticks)?$/);
      const goal = match && api.goals.find((each) => each.id === match[1]);
      if (match && !goal) return refused(copy.server.goals.goneError, 404);
      if (goal && match?.[2] && method === "POST") {
        const tick = { goalId: goal.id, day: today };
        api.ticks.push(tick);
        return record("ticked", goal, () => {
          api.ticks.splice(api.ticks.lastIndexOf(tick), 1);
        });
      }
      if (goal && match?.[2] && method === "DELETE") {
        const at = api.ticks.findLastIndex((tick) => tick.goalId === goal.id);
        if (at === -1) return refused(copy.server.goals.noneThisWeekError, 409);
        const [tick] = api.ticks.splice(at, 1);
        return record("unticked", goal, () => {
          if (tick) api.ticks.push(tick);
        });
      }
      if (goal && method === "PATCH") {
        const patch = parseHandGoalPatch(body);
        if (!patch.ok) return refused(patch.message, 400);
        if (patch.value.name !== undefined && taken(patch.value.name, goal.id)) return refused(goalNameTaken, 409);
        const before = { ...goal };
        Object.assign(goal, patch.value);
        return record("edited", goal, () => Object.assign(goal, before));
      }
      if (goal && method === "DELETE") {
        const at = api.goals.indexOf(goal);
        api.goals.splice(at, 1);
        return record("deleted", goal, () => api.goals.splice(at, 0, goal));
      }
      const undo = path.match(/^\/api\/changes\/(.+)\/undo$/);
      const change = undo && journal.find((each) => each.id === undo[1]);
      if (method === "POST" && change) {
        journal.splice(journal.indexOf(change), 1);
        change.restore();
        return Response.json({ undone: { id: change.id, label: "undone" } });
      }
      return fallback ? fallback(url, init) : refused(copy.common.notFoundError, 404);
    }),
  };
  return api;
}
