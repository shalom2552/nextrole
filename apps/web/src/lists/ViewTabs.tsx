import { copy } from "@nextrole/shared";
import { ChevronDownIcon, LoaderCircleIcon, PlusIcon } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { isTransient } from "../api/client";
import { loadFailure } from "../api/query-client";
import { IconButton } from "../components/IconButton";
import { LoadError } from "../components/LoadError";
import { useBelow } from "../hooks/use-below";
import { showErrorToast } from "../undo/undo";
import { segmentedChoice, segmentedCurrent, segmentedHit, segmentedThumb, segmentedTrack } from "../components/SegmentedControl";
import { SegmentedScroller, segmentedScrollChoice } from "../components/SegmentedScroller";
import { thumbChoice, useSlidingThumb } from "../components/sliding-thumb";
import type { ViewsHandle } from "./use-views";
import { ViewMenu } from "./ViewMenu";

export interface ViewTabsParts {
  tabs: ReactNode;
  actions: ReactNode;
}

const allKey = "";
const keyOf = (id: string | null) => id ?? allKey;
function saveFailed(error: unknown, name: string | null) {
  const failed = name === null ? copy.lists.views.saveError : copy.lists.views.saveNamedError(name);
  showErrorToast(error, failed);
}

export function useViewTabs(handle: ViewsHandle, landing?: RefObject<HTMLElement | null>, listFailed = false): ViewTabsParts {
  const { views, current, fixed, storable, loose, saving, switchTo: onSwitch, save: onSave, saveAsNew: onSaveAsNew, reset: onReset, rename: onRename, remove: onDelete } = handle;
  const loaded = views.data;
  const saved = useMemo(() => loaded?.filter((view) => view.key === null), [loaded]);
  const failure = loadFailure(views);
  const saidBelow = listFailed && isTransient(failure);
  const selected = fixed || saved === undefined || saved.some((view) => view.id === current) ? current : null;
  const tabs: readonly { id: string | null; name: string }[] = [{ id: null, name: copy.lists.views.all }, ...(saved ?? [])];
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [toName, setToName] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [seenSelected, setSeenSelected] = useState(selected);
  if (seenSelected !== selected) {
    setSeenSelected(selected);
    setFocusKey(null);
    if (menuFor !== selected) setMenuFor(null);
    if (toName !== selected) setToName(null);
  }
  const rovingKey = focusKey !== null && tabs.some((tab) => keyOf(tab.id) === focusKey) ? focusKey : keyOf(selected);
  const [busyOn, setBusyOn] = useState<"save" | "new" | null>(null);
  const busy = busyOn !== null;
  const phone = useBelow("md");
  const actionSize = phone ? "sm" : "default";
  const trackBox = useRef<HTMLDivElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const actionsBox = useRef<HTMLDivElement>(null);
  const { root: tabList, thumbAt } = useSlidingThumb<HTMLDivElement>(tabs.findIndex((tab) => tab.id === selected));
  const changedId = useId();
  const optionsId = useId();

  const tabFor = (id: string | null) => scroller.current?.querySelector<HTMLElement>(`[data-view-tab="${CSS.escape(keyOf(id))}"]`) ?? null;

  function refocus(id: string | null) {
    const active = document.activeElement;
    if (active !== document.body && active !== null && !actionsBox.current?.contains(active)) return;
    (tabFor(id) ?? (phone ? null : landing?.current))?.focus();
  }

  useLayoutEffect(() => {
    if (toName === null || toName !== selected) return;
    scroller.current?.querySelector<HTMLElement>(`[data-view-tab="${CSS.escape(toName)}"]`)?.focus({ preventScroll: true });
    setToName(null);
    setNaming(toName);
    setMenuFor(toName);
  }, [toName, selected]);

  const latest = useRef({ loaded, selected });
  latest.current = { loaded, selected };

  async function saveInto(): Promise<boolean> {
    const on = selected;
    const name = on === null ? copy.lists.views.all : (loaded?.find((view) => view.id === on)?.name ?? null);
    try {
      await onSave();
      return true;
    } catch (error) {
      const now = latest.current;
      const gone = on !== null && !now.loaded?.some((view) => view.id === on);
      if (now.selected === on && !gone) saveFailed(error, name);
      return false;
    }
  }

  const keepKey = storable ? JSON.stringify([current, saving]) : null;
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const failed = keepKey !== null && keepKey === failedKey;
  const marked = loose || failed;
  const [keeping, setKeeping] = useState(false);
  const sent = useRef<string | null>(null);
  const keep = useEffectEvent(async (key: string) => {
    setKeeping(true);
    sent.current = key;
    const done = await saveInto();
    setFailedKey(done ? null : key);
    setKeeping(false);
  });
  useEffect(() => {
    if (keepKey === null) sent.current = null;
    if (keepKey === null || keeping || keepKey === sent.current) return;
    void keep(keepKey);
  }, [keepKey, keeping]);

  async function saveAsNew(): Promise<boolean> {
    try {
      setToName((await onSaveAsNew()).id);
      return true;
    } catch (error) {
      saveFailed(error, null);
      return false;
    }
  }

  async function remove(id: string): Promise<boolean> {
    try {
      await onDelete(id);
    } catch {
      return false;
    }
    tabFor(null)?.focus();
    return true;
  }

  async function save() {
    if (busy) return;
    setBusyOn("save");
    const on = selected;
    const done = await saveInto();
    setBusyOn(null);
    if (done) refocus(on);
  }

  async function create() {
    if (busy) return;
    setBusyOn("new");
    await saveAsNew();
    setBusyOn(null);
  }

  function reset() {
    onReset();
    refocus(selected);
  }

  function choose(id: string | null) {
    if (id === selected) return;
    setMenuFor(null);
    onSwitch(id);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const all = [...event.currentTarget.querySelectorAll<HTMLElement>("[role=tab]")];
    const at = document.activeElement instanceof HTMLElement ? all.indexOf(document.activeElement) : -1;
    if (at < 0) return;
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: all.length - 1 }[event.key];
    if (to === undefined) return;
    event.preventDefault();
    const next = all[(to + all.length) % all.length];
    next?.focus();
    setFocusKey(next?.dataset.viewTab ?? null);
  }

  const track = (
    <div ref={trackBox} data-slot="view-tabs" className={cn(segmentedTrack, "min-w-0 items-center")}>
      <SegmentedScroller ref={scroller} over={trackBox} current={tabs.some((tab) => tab.id === selected) ? keyOf(selected) : null}>
        <div ref={tabList} role="tablist" aria-label={copy.lists.views.tabs} onKeyDown={onKeyDown} className="isolate flex items-center gap-segment">
          {tabs.map((tab, index) => {
            const key = keyOf(tab.id);
            const on = tab.id === selected;
            const menu = on && tab.id !== null;
            const open = menu && menuFor === tab.id;
            const element = (
              <button
                key={key}
                type="button"
                role="tab"
                {...thumbChoice}
                data-slot="segmented-choice"
                data-view-tab={key}
                aria-selected={on}
                tabIndex={key === rovingKey ? 0 : -1}
                aria-describedby={[on && marked && changedId, menu && optionsId].filter(Boolean).join(" ") || undefined}
                aria-haspopup={menu ? "dialog" : undefined}
                aria-expanded={menu ? open : undefined}
                {...(menu ? {} : { "aria-controls": undefined })}
                onClick={() => choose(tab.id)}
                onPointerEnter={showCutName}
                className={cn(
                  segmentedChoice,
                  segmentedHit,
                  segmentedScrollChoice,
                  "group/tab gap-inline text-view-tab focus-visible:-outline-offset-(--spacing-focus-outline)!",
                  on ? cn(segmentedCurrent, "max-w-full") : "max-w-view-tab",
                )}
              >
                {thumbAt(index, segmentedThumb)}
                <span className="grid min-w-0">
                  <span aria-hidden className="invisible col-start-1 row-start-1 truncate text-view-tab-current">
                    {tab.name}
                  </span>
                  <span data-tab-name="" className={cn("col-start-1 row-start-1 truncate", on && "text-view-tab-current")}>
                    {tab.name}
                  </span>
                </span>
                {on && marked && <span aria-hidden data-slot="unsaved-cue" className="size-cue shrink-0 rounded-chip bg-primary-ink" />}
                {menu && (
                  <span
                    aria-hidden
                    className="absolute inset-y-0 right-0 flex items-center rounded-r-item bg-linear-to-r from-transparent to-segment-thumb to-25% pr-segment-x pl-segment-x opacity-0 transition-opacity group-hover/tab:opacity-100"
                  >
                    <ChevronDownIcon className="size-icon text-faint" />
                  </span>
                )}
              </button>
            );
            if (tab.id === null) return element;
            const id = tab.id;
            return (
              <ViewMenu
                key={key}
                view={{ id, name: tab.name }}
                open={open}
                onOpenChange={(next) => {
                  if (next && !menu) return;
                  setMenuFor(next ? id : null);
                  if (!next) setNaming(null);
                }}
                trigger={element}
                naming={naming === id}
                onDuplicate={saveAsNew}
                onDelete={() => remove(id)}
                onRename={(name) => onRename(id, name)}
              />
            );
          })}
        </div>
        {saved === undefined && !failure && <Skeleton className="mx-segment-x h-line w-loading-value shrink-0" />}
      </SegmentedScroller>
      {saved !== undefined && <IconButton label={copy.lists.views.new} icon={PlusIcon} aria-disabled={busy || undefined} onClick={() => void create()} />}
    </div>
  );

  return {
    tabs: fixed ? null : (
      <div className="flex min-w-0 items-center gap-buttons">
        {track}
        {failure && !saidBelow && <LoadError inline title={copy.lists.views.loadError} error={failure} onRetry={() => void views.refetch()} className="flex-1" />}
        <span id={changedId} hidden>
          {copy.lists.views.unsaved}
        </span>
        <span id={optionsId} hidden>
          {copy.lists.views.opensOptions}
        </span>
      </div>
    ),
    actions: marked ? (
      <div ref={actionsBox} className="flex shrink-0 items-center gap-buttons">
        <Button variant="ghost" size={actionSize} aria-label={copy.lists.views.resetChanges} data-edge={phone ? "start" : undefined} onClick={reset}>
          {copy.lists.views.reset}
        </Button>
        {saved !== undefined && !fixed && selected === null && loose && (
          <Button variant="outline" size={actionSize} aria-disabled={busy || undefined} onClick={() => void create()}>
            {busyOn === "new" && <LoaderCircleIcon aria-hidden className="animate-spin" />}
            {copy.lists.views.saveAs}
          </Button>
        )}
        {saved !== undefined && failed && (
          <Button variant="outline" size={actionSize} aria-disabled={busy || undefined} aria-label={copy.lists.views.saveChanges} onClick={() => void save()}>
            {busyOn === "save" && <LoaderCircleIcon aria-hidden className="animate-spin" />}
            {copy.lists.views.save}
          </Button>
        )}
      </div>
    ) : null,
  };
}

function showCutName(event: PointerEvent<HTMLButtonElement>) {
  const name = event.currentTarget.querySelector<HTMLElement>("[data-tab-name]");
  event.currentTarget.title = name && name.scrollWidth > name.clientWidth ? (name.textContent ?? "") : "";
}
