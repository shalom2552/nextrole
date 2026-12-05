import { daysSince } from "@nextrole/shared";

export type WhenTone = "overdue" | "due" | "ahead" | "done";

export const whenTones: Record<WhenTone, string> = {
  overdue: "text-destructive",
  due: "text-muted-foreground",
  ahead: "text-muted-foreground",
  done: "text-faint",
};

export const dueTone = (at: string, today: string): WhenTone => (daysSince(at, today) > 0 ? "overdue" : "due");
