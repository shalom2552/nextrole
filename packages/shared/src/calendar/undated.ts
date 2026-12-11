export const undatedPath = "/api/tasks/undated";

export const undatedMax = 20;

export interface UndatedTask {
  type: string;
  id: string;
  title: string;
  done?: true;
}

export interface UndatedCut {
  items: UndatedTask[];
  total: number;
}
