import { Request } from "@/lib/shared-value";

declare module "@tanstack/history" {
  interface HistoryState {
    editDashboard?: string;
  }
}

export const editRequest = new Request();

let awaited: string | undefined;

export function editOnArrival(): { editDashboard: string } {
  awaited = String(Date.now());
  return { editDashboard: awaited };
}

export function takeArrival(token: string | undefined): boolean {
  if (token === undefined || token !== awaited) return false;
  awaited = undefined;
  return true;
}
