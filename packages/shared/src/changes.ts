export interface ChangeSummary {
  id: string;
  label: string;
}

export interface Written<T> {
  data: T;
  change: ChangeSummary | null;
}
