import { allViewKey, copy, inViewOrder } from "@nextrole/shared";
import { closestCenter, DndContext, type DragEndEvent, type Modifier, useSensors } from "@dnd-kit/core";
import { arrayMove, horizontalListSortingStrategy, SortableContext, useSortable } from "@dnd-kit/sortable";
import { CSS as DndCSS } from "@dnd-kit/utilities";
import { ChevronDownIcon, LoaderCircleIcon, PlusIcon } from "lucide-react";
import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { isTransient } from "../api/client";
import { loadFailure } from "../api/query-client";
import { IconButton } from "../components/IconButton";
import { usePressSensors } from "../components/press-sensors";
import { useSortableAnnouncements } from "../components/SortableRows";
import { LoadError } from "../components/LoadError";
import { useBelow } from "../hooks/use-below";
import { showErrorToast } from "../undo/undo";
import { segmentedChoice, segmentedCurrent, segmentedHit, segmentedThumb, segmentedTrack } from "../components/SegmentedControl";
import { SegmentedScroller, segmentedScrollChoice } from "../components/SegmentedScroller";
import { thumbChoice, useSlidingThumb } from "../components/sliding-thumb";
import type { ViewsHandle } from "./use-views";
import { AllMenu, ViewMenu } from "./ViewMenu";

export interface ViewTabsParts {
  tabs: ReactNode;
  actions: ReactNode;
}

const allKey = "";
const keyOf = (id: string | null) => id ?? allKey;
const idOf = (key: string) => (key === allKey ? null : key);
const sidewaysOnly: Modifier = ({ transform }) => ({ ...transform, y: 0 });

interface Tab {
  id: string | null;
  name: string;
}

export function tabsOf(loaded: readonly { id: string; key: string | null; name: string }[] | undefined): readonly Tab[] {
  const all = { id: null, name: copy.lists.views.all };
  const rows = loaded?.filter(inViewOrder) ?? [];
  const tabs = rows.map((view) => (view.key === allViewKey ? all : { id: view.id, name: view.name }));
  return rows.some((view) => view.key === allViewKey) ? tabs : [all, ...tabs];
}
function saveFailed(error: unknown, name: string | null) {
  const failed = name === null ? copy.lists.views.saveError : copy.lists.views.saveNamedError(name);
  showErrorToast(error, failed);
}

export interface ViewSlide {
  shown: string | null;
  pick: (id: string | null) => void;
}

export function useViewTabs(handle: ViewsHandle, landing?: RefObject<HTMLElement | null>, listFailed = false, slide?: ViewSlide): ViewTabsParts {
  const { views, current, fixed, storable, loose, saving, switchTo: onSwitch, save: onSave, saveAsNew: onSaveAsNew, reset: onReset, rename: onRename, remove: onDelete, reorder: onReorder } = handle;
  const loaded = views.data;
  const saved = useMemo(() => loaded?.filter((view) => view.key === null), [loaded]);
  const failure = loadFailure(views);
  const saidBelow = listFailed && isTransient(failure);
  const selected = fixed || saved === undefined || saved.some((view) => view.id === current) ? current : null;
  const ordered = useMemo(() => tabsOf(loaded), [loaded]);
  const [order, setOrder] = useState<readonly string[] | null>(null);
  const tabs = order ? order.flatMap((key) => ordered.filter((tab) => keyOf(tab.id) === key)) : ordered;
  const tabKeys = tabs.map((tab) => keyOf(tab.id));
  const sensors = useSensors(...usePressSensors());
  const announcements = useSortableAnnouncements(tabKeys);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [toName, setToName] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [seenSelected, setSeenSelected] = useState(selected);
  if (seenSelected !== selected) {
    setSeenSelected(selected);
    setFocusKey(null);
    if (menuFor !== keyOf(selected)) setMenuFor(null);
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
  const { root: tabList, thumbAt } = useSlidingThumb<HTMLDivElement>(tabs.findIndex((tab) => tab.id === (slide ? slide.shown : selected)));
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
    (slide?.pick ?? onSwitch)(id);
  }

  async function arrange(keys: string[], name: string, madeDefault = false): Promise<boolean> {
    setOrder(keys);
    try {
      await onReorder(keys.map(idOf), madeDefault);
      return true;
    } catch (error) {
      showErrorToast(error, copy.lists.views.moveError(name));
      return false;
    } finally {
      setOrder(null);
    }
  }

  function makeDefault(tab: Tab) {
    const key = keyOf(tab.id);
    return arrange([key, ...tabKeys.filter((other) => other !== key)], tab.name, true);
  }

  function move({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const name = tabs.find((tab) => keyOf(tab.id) === active.id)?.name ?? "";
    void arrange(arrayMove(tabKeys, tabKeys.indexOf(String(active.id)), tabKeys.indexOf(String(over.id))), name);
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
        <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[sidewaysOnly]} accessibility={{ announcements }} onDragEnd={move}>
          <SortableContext items={tabKeys} strategy={horizontalListSortingStrategy}>
            <div ref={tabList} role="tablist" aria-label={copy.lists.views.tabs} onKeyDown={onKeyDown} className="isolate flex items-center gap-segment">
              {tabs.map((tab, index) => {
                const key = keyOf(tab.id);
                const on = tab.id === selected;
                const menu = on && (tab.id !== null || index > 0);
                const open = menu && menuFor === key;
                const element = (sortable: SortableParts) => (
                  <button
                    ref={sortable.ref}
                    style={sortable.style}
                    {...sortable.listeners}
                    type="button"
                    role="tab"
                    {...thumbChoice}
                    data-slot="segmented-choice"
                    data-view-tab={key}
                    aria-selected={on}
                    tabIndex={key === rovingKey ? 0 : -1}
                    aria-describedby={[on && marked && changedId, menu && optionsId].filter(Boolean).join(" ") || undefined}
                    aria-haspopup={menu ? (tab.id === null ? "menu" : "dialog") : undefined}
                    aria-expanded={menu ? open : undefined}
                    {...(menu ? {} : { "aria-controls": undefined })}
                    onClick={() => choose(tab.id)}
                    onPointerEnter={showCutName}
                    className={cn(
                      segmentedChoice,
                      segmentedHit,
                      segmentedScrollChoice,
                      "group/tab gap-inline text-view-tab [-webkit-touch-callout:none] focus-visible:-outline-offset-(--spacing-focus-outline)!",
                      on ? cn(segmentedCurrent, "max-w-full") : "max-w-view-tab",
                      sortable.dragging && "z-10",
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
                        className="absolute inset-y-0 right-0 hidden items-center rounded-r-item bg-linear-to-r from-transparent to-segment-thumb to-25% pr-segment-x pl-segment-x opacity-0 transition-opacity group-hover/tab:opacity-100 pointer-fine:flex"
                      >
                        <ChevronDownIcon className="size-icon text-faint" />
                      </span>
                    )}
                  </button>
                );
                const onOpenChange = (next: boolean) => {
                  if (next && !menu) return;
                  setMenuFor(next ? key : null);
                  if (!next) setNaming(null);
                };
                const onMakeDefault = index > 0 ? () => makeDefault(tab) : undefined;
                const id = tab.id;
                return (
                  <SortableTab key={key} id={key} label={tab.name} disabled={saved === undefined || tabs.length < 2}>
                    {(sortable) =>
                      id === null ? (
                        onMakeDefault ? (
                          <AllMenu open={open} onOpenChange={onOpenChange} trigger={element(sortable)} onMakeDefault={onMakeDefault} />
                        ) : (
                          element(sortable)
                        )
                      ) : (
                        <ViewMenu
                          view={{ id, name: tab.name }}
                          open={open}
                          onOpenChange={onOpenChange}
                          trigger={element(sortable)}
                          naming={naming === id}
                          onMakeDefault={onMakeDefault}
                          onDelete={() => remove(id)}
                          onRename={(name) => onRename(id, name)}
                        />
                      )
                    }
                  </SortableTab>
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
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

interface SortableParts {
  ref: Ref<HTMLButtonElement>;
  style: CSSProperties;
  listeners: Record<string, unknown> | undefined;
  dragging: boolean;
}

function SortableTab({ id, label, disabled, children }: { id: string; label: string; disabled: boolean; children: (sortable: SortableParts) => ReactElement }) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id, disabled, data: { label } });
  return children({ ref: setNodeRef, style: { transform: DndCSS.Transform.toString(transform), transition }, listeners, dragging: isDragging });
}

function showCutName(event: PointerEvent<HTMLButtonElement>) {
  const name = event.currentTarget.querySelector<HTMLElement>("[data-tab-name]");
  event.currentTarget.title = name && name.scrollWidth > name.clientWidth ? (name.textContent ?? "") : "";
}
