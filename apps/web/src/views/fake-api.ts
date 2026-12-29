import {
  copy,
  changeLabel,
  defaultListState,
  type EntityType,
  entityTypeOf,
  type FieldErrors,
  inViewOrder,
  parseViewDraft,
  parseViewOrder,
  parseViewPatch,
  type SavedView,
  viewGone,
  viewNameTaken,
  viewOrderPath,
} from "@nextrole/shared";
import { type Mock, vi } from "vitest";
import { testId } from "../option-lists/fake-api";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

interface FakeViewsApi {
  fetch: Mock<Fetch>;
  views: SavedView[];
}

const stamp = "2026-01-01T00:00:00.000Z";

export function testView(n: number, view: Partial<SavedView> & Pick<SavedView, "name">): SavedView {
  const entityType = view.entityType ?? "contacts";
  const type = entityTypeOf(entityType);
  if (!type) throw new Error(`No record type ${entityType}.`);
  return { id: testId(800 + n), entityType, key: null, state: defaultListState(type), createdAt: stamp, updatedAt: stamp, ...view };
}

export function fakeViewsApi(views: SavedView[], fallback: Fetch): FakeViewsApi {
  const api: FakeViewsApi = { fetch: vi.fn(), views };
  let nextId = 850;
  let nextChange = 1;
  const change = (label: string) => ({ id: `view-change-${nextChange++}`, label });
  const taken = (entityType: string, name: string, except?: string) =>
    api.views.some((view) => view.id !== except && view.key === null && view.entityType === entityType && view.name.toLowerCase() === name.toLowerCase());
  const refuse = () => Response.json({ message: viewNameTaken, errors: { name: viewNameTaken } }, { status: 409 });
  const kept = (how: "renamed" | "deleted") => {
    const message = copy.lists.views.builtInKept(how);
    return Response.json({ message, ...(how === "renamed" && { errors: { name: message } }) }, { status: 409 });
  };
  const invalid = ({ message, errors }: { message: string; errors: FieldErrors }) => Response.json({ message, errors }, { status: 400 });

  api.fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (url === viewOrderPath) {
      const parsed = parseViewOrder(JSON.parse(String(init?.body)));
      if (!parsed.ok) return invalid(parsed);
      const { entityType, ids } = parsed.value;
      const ordered = api.views.filter((view) => view.entityType === entityType && inViewOrder(view));
      if (ids.length !== ordered.length || !ordered.every((view) => ids.includes(view.id))) return Response.json({ message: copy.lists.views.orderStale }, { status: 409 });
      const sorted = ordered.toSorted((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
      api.views = [...api.views.filter((view) => !ordered.includes(view)), ...sorted];
      const { labels } = entityTypeOf(entityType) as EntityType;
      return Response.json({
        data: api.views.filter((view) => view.entityType === entityType),
        change: change(changeLabel.changedWhole({ text: copy.changes.typeViews(labels), user: false }, "reordered")),
      });
    }
    const match = url.match(/^\/api\/views(?:\/([^/?]+))?(?:\?entityType=(.+))?$/);
    if (!match) return fallback(url, init);
    const [, id, entityType] = match;
    const method = init?.method ?? "GET";
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;

    if (method === "GET") return Response.json(api.views.filter((view) => view.entityType === entityType));
    if (method === "POST") {
      const parsed = parseViewDraft(body);
      if (!parsed.ok) return invalid(parsed);
      const draft = parsed.value;
      if (taken(draft.entityType, draft.name)) return refuse();
      const created = { id: testId(nextId++), key: null, createdAt: stamp, updatedAt: stamp, ...draft };
      api.views = [...api.views, created];
      return Response.json({ data: created, change: change(changeLabel.added(copy.terms.view, created.name)) });
    }
    const current = api.views.find((view) => view.id === id);
    if (!current) return Response.json({ message: viewGone }, { status: 404 });
    if (method === "PATCH") {
      const parsed = parseViewPatch(body, entityTypeOf(current.entityType) as EntityType);
      if (!parsed.ok) return invalid(parsed);
      const patch = parsed.value;
      if (current.key !== null && patch.name !== undefined && patch.name !== current.name) return kept("renamed");
      if (patch.name !== undefined && current.key === null && taken(current.entityType, patch.name, current.id)) return refuse();
      const updated = { ...current, ...patch };
      api.views = api.views.map((view) => (view.id === id ? updated : view));
      const label = updated.name !== current.name ? changeLabel.renamed(current.name, updated.name) : changeLabel.edited(copy.terms.view, current.name);
      return Response.json({ data: updated, change: change(label) });
    }
    if (current.key !== null) return kept("deleted");
    api.views = api.views.filter((view) => view.id !== id);
    return Response.json({ data: current, change: change(changeLabel.deleted(copy.terms.view, current.name)) });
  });
  return api;
}
