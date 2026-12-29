import { dueGroup } from "@nextrole/shared";

export type WhenTone = "overdue" | "due" | "ahead" | "done";

export const whenTones: Record<WhenTone, string> = {
  overdue: "text-overdue",
  due: "text-muted-foreground",
  ahead: "text-muted-foreground",
  done: "text-faint",
};

export const dueTone = (at: string, today: string): WhenTone => (dueGroup(at, false, today) === "overdue" ? "overdue" : "due");
