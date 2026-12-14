import { blockType, copy } from "@nextrole/shared";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { focusLost } from "@/lib/focus-lost";
import { errorMessage } from "../api/client";
import type { DialogDraft, DialogHandle } from "../components/ResponsiveDialog";
import { SharedValue, useSharedValue } from "../lib/shared-value";
import { showMessageToast } from "../undo/undo";
import { shownOnly } from "./Calendar";
import { anySending, type DraftBlock, failedDraft, type NewBlockDraft, type NewBlockDrafts, startedBeside, whenSent, withDraft, withoutDraft } from "./new-block";

declare module "@tanstack/history" {
  interface HistoryState {
    newBlock?: string;
  }
}

export type Search = Record<string, unknown>;

const panelKeys = ["block", "on"];

export function useSearchOn(path: string): Search {
  const search = useLocation({ select: (location): Search | null => (location.pathname === path ? location.search : null) });
  const [kept, setKept] = useState<Search>(search ?? {});
  if (search !== null && search !== kept) setKept(search);
  return search ?? kept;
}

export const withoutBlock = ({ block: _, on: _on, ...rest }: Search): Search => rest;

export const blockButton = (key: string) => shownOnly(document, `button[data-item-type="${blockType.slug}"][data-item-id="${key}"]`)[0];

function reveal(selector: string) {
  const item = shownOnly(document, selector)[0];
  const scroller = item?.closest<HTMLElement>("[data-slot=calendar-scroller]");
  if (!item || !scroller) return;
  const sheet = document.querySelector<HTMLElement>("[data-slot=drawer-content]");
  const area = scroller.getBoundingClientRect();
  const bottom = sheet ? Math.min(area.bottom, window.innerHeight - sheet.offsetHeight) : area.bottom;
  const box = item.getBoundingClientRect();
  const above = (item.closest<HTMLElement>("[data-slot=calendar-grid]")?.offsetHeight ?? 0) / 48;
  const top = area.top + above;
  const by = box.top < top ? box.top - top : box.bottom > bottom ? Math.min(box.top - top, box.bottom - bottom) : 0;
  if (by !== 0) scroller.scrollBy({ top: by, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}

export function useRevealed(selected: string | null, drafted: string | null, placed: boolean) {
  const revealed = selected ?? drafted;
  useEffect(() => {
    if (revealed === null || !placed) return;
    const frame = requestAnimationFrame(() => reveal(selected ? `[data-slot=calendar-item][data-item-id="${selected}"]` : "[data-slot=calendar-draft]"));
    return () => cancelAnimationFrame(frame);
  }, [revealed, placed, selected]);
}

export function useGoneClose(gone: boolean, selected: string | null, shownId: string | null | undefined, close: () => void) {
  const seen = useRef<string | null>(null);
  useEffect(() => {
    if (shownId) seen.current = shownId;
  }, [shownId]);
  useEffect(() => {
    if (!gone) return;
    if (seen.current !== selected) showMessageToast(copy.calendar.blockGone);
    close();
  }, [gone, selected, close]);
}

interface Created {
  id: string;
  search?: Search;
}

interface BlockRouteOptions<Block extends DraftBlock> {
  to: string;
  create: (named: Block) => Promise<Created>;
  late: (id: string, sent: Block, now: Block) => void;
  reopenAt?: (failed: Block) => Search;
}

type Here = { search: Search; state: { panel?: string[]; newBlock?: string } };

export function useBlockRoute<Block extends DraftBlock>({ to, create, late, reopenAt }: BlockRouteOptions<Block>) {
  const router = useRouter();
  const navigate = useNavigate();
  const search = useSearchOn(to);
  const marker = useLocation({ select: (location) => location.state.newBlock ?? null });
  const [newBlocks] = useState(() => new SharedValue<NewBlockDrafts<Block>>(new Map()));
  const stored = useSharedValue(newBlocks);
  const draft = marker === null ? null : (stored.get(marker) ?? null);
  const selected = typeof search.block === "string" ? search.block : null;
  const panel = useRef<DialogHandle>(null);
  const leavePanel = useCallback((go: () => void) => (panel.current ? panel.current.leave(go) : go()), []);

  const here = useCallback(() => router.state.location as Here, [router]);
  const show = useCallback(
    (next: (current: Search) => Search, newBlock?: string) => {
      const { search: current, state } = here();
      const open = typeof current.block === "string" || state.newBlock !== undefined;
      void navigate({ to, search: next, state: open ? (was) => ({ ...was, newBlock }) : { panel: panelKeys, newBlock }, replace: open, resetScroll: false });
    },
    [here, navigate, to],
  );
  const close = useCallback(() => {
    if (here().state.panel) router.history.back({ ignoreBlocker: true });
    else void navigate({ to, search: withoutBlock, state: {}, replace: true, resetScroll: false });
  }, [here, navigate, router, to]);
  const go = useCallback((next: (current: Search) => Search) => void navigate({ to, search: next, state: true, replace: true, resetScroll: false }), [navigate, to]);
  const startNew = useCallback(
    (started: NewBlockDraft<Block>) =>
      leavePanel(() => {
        newBlocks.set(startedBeside(newBlocks.get(), started));
        show(withoutBlock, started.block.key);
      }),
    [leavePanel, newBlocks, show],
  );

  const shownDraft = () => (marker === null ? undefined : newBlocks.get().get(marker));
  const putDraft = (next: NewBlockDraft<Block>) => newBlocks.set(withDraft(newBlocks.get(), next));

  function reopenFailed(): boolean {
    const failed = failedDraft(newBlocks.get(), here().state.newBlock ?? null);
    if (failed) leavePanel(() => show((current) => ({ ...withoutBlock(current), ...reopenAt?.(failed) }), failed.key));
    return failed !== null;
  }

  function commitNew(): boolean {
    const now = shownDraft();
    if (!now || now.sent !== null) return true;
    const name = now.block.name.trim();
    if (name === "") return false;
    const named = { ...now.block, name };
    const { key } = named;
    putDraft({ ...now, sent: named, error: null });
    create(named).then(
      (created) => {
        const current = newBlocks.get().get(key);
        if (!current) return;
        late(created.id, named, current.block);
        if (here().state.newBlock !== key) return newBlocks.set(withoutDraft(newBlocks.get(), key));
        putDraft({ ...current, created: created.id });
        void navigate({
          to,
          search: (shown: Search) => ({ ...shown, block: created.id, ...created.search }),
          state: (was) => ({ ...was, newBlock: undefined }),
          replace: true,
          resetScroll: false,
        });
      },
      (error: unknown) => {
        const current = newBlocks.get().get(key);
        if (!current) return;
        putDraft({ ...current, sent: null, error: errorMessage(error, copy.records.page.createError(copy.terms.block)) });
        reopenFailed();
      },
    );
    return true;
  }

  function editNew(patch: Partial<Block>) {
    const now = shownDraft();
    if (!now) return;
    const block = { ...now.block, ...patch };
    putDraft({ ...now, block, ...(patch.name !== undefined && { error: null }) });
    if (now.created !== null) late(now.created, now.block, block);
  }

  const panelDraft = (holds: (block: Block) => boolean, edits?: { unsaved: boolean; discard: () => void }): DialogDraft => {
    const sends = { sending: anySending(stored), sent: () => whenSent(newBlocks) };
    return draft
      ? { unsaved: draft.sent === null && holds(draft.block), save: commitNew, discard: () => newBlocks.set(withoutDraft(newBlocks.get(), draft.block.key)), ...sends }
      : { unsaved: edits?.unsaved ?? false, save: () => false, discard: () => edits?.discard(), ...sends };
  };

  const draftKeyOf = (id: string | null) => [...stored.values()].find((each) => each.created !== null && each.created === id)?.block.key;

  const focusAfterClose = useRef<HTMLElement | null>(null);
  const createId = useId();
  function afterPanel(id: string | null) {
    const next = focusAfterClose.current;
    focusAfterClose.current = null;
    if (reopenFailed()) return;
    if (next?.isConnected) next.focus({ preventScroll: true });
    else if (focusLost()) (id ? blockButton(id) : document.getElementById(createId))?.focus({ preventScroll: true });
  }

  return { search, selected, draft, panel, leavePanel, here, show, close, go, startNew, commitNew, editNew, panelDraft, draftKeyOf, focusAfterClose, createId, afterPanel };
}
