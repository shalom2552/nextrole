import { dashboard } from "../copy/dashboard.js";

export function storedWidgetTitle(kind: string): string {
  const { kinds, unknownKind } = dashboard;
  return Object.hasOwn(kinds, kind) ? kinds[kind as keyof typeof kinds].title : unknownKind;
}
