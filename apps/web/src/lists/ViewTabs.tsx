import { ChevronDownIcon, CopyPlusIcon, LoaderCircleIcon, RefreshCwIcon, RotateCcwIcon } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, useId, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ApiError } from "../api/client";
import { loadFailure } from "../api/query-client";
import { LoadError } from "../components/LoadError";
import { useScrollEdges } from "../components/scroll-edges";
import { useBelow } from "../hooks/use-below";
import type { ViewsHandle } from "./use-views";
import { ViewMenu } from "./ViewMenu";

// A rename rejects with the api's refusal, shown at the name; a delete's failure is toasted by the delete itself.
export interface ViewTabsProps {
  views: ViewsHandle;
}

const allKey = "";
const keyOf = (id: string | null) => id ?? allKey;
// Names the view and that the save failed, then why, when the api said.
function saveFailed(error: unknown, name: string | null) {
  const failed = name === null ? "Couldn't save view." : `Couldn't save view “${name}”.`;
  toast.error(error instanceof ApiError ? `${failed} ${error.message}` : failed);
}

// "All" and each saved view as tabs; the current one opens its menu when pressed again (rename, save as new, delete).
// While the list differs from its view, the current tab carries a dot and Save and Reset follow the tabs, pinned at the
// row's end once the tabs scroll. On a phone a saved view's Reset is in its menu, so a long current tab keeps its room.
export function ViewTabs({ views: handle }: ViewTabsProps) {
  const { views, current, dirty, switchTo: onSwitch, save: onSave, saveAsNew: onSaveAsNew, reset: onReset, rename: onRename, remove: onDelete } = handle;
  const saved = views.data;
  const failure = loadFailure(views);
  // A view not among those loaded reads as All; while they load, the list is waiting for it, so no tab is current.
  const selected = saved === undefined || saved.some((view) => view.id === current) ? current : null;
  const tabs: readonly { id: string | null; name: string }[] = [{ id: null, name: "All" }, ...(saved ?? [])];
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // A view just made, whose menu opens with its placeholder name to replace once its tab is current.
  const [toName, setToName] = useState<string | null>(null);
  const [naming, setNaming] = useState<string | null>(null);
  // The tab Tab lands on in the row, moved by the arrow keys; the current one until then.
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [seenSelected, setSeenSelected] = useState(selected);
  if (seenSelected !== selected) {
    setSeenSelected(selected);
    setFocusKey(null);
    // A menu asked for stays asked only for the view it was asked for (a new view being named may become current after).
    if (menuFor !== selected) setMenuFor(null);
    if (toName !== selected) setToName(null);
  }
  const rovingKey = focusKey !== null && tabs.some((tab) => keyOf(tab.id) === focusKey) ? focusKey : keyOf(selected);
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(scroller);
  const actions = useRef<HTMLDivElement>(null);
  const changedId = useId();
  const optionsId = useId();
  const phone = useBelow("md");

  const tabFor = (id: string | null) => scroller.current?.querySelector<HTMLElement>(`[data-view-tab="${CSS.escape(keyOf(id))}"]`) ?? null;

  // The current tab is scrolled into the row's view, so it can always be found; only the row scrolls, never the page.
  // Run when the current tab changes, arrives with the views or is renamed, and when the row narrows (Save and Reset
  // come); never on other renders, which would undo the user's scroll.
  const selectedKey = keyOf(selected);
  const selectedName = tabs.find((tab) => keyOf(tab.id) === selectedKey)?.name;
  useLayoutEffect(() => {
    const box = scroller.current;
    const tab = selectedName !== undefined ? box?.querySelector<HTMLElement>(`[data-view-tab="${CSS.escape(selectedKey)}"]`) : null;
    if (!box || !tab) return;
    function reveal() {
      if (!box || !tab) return;
      // Clear of the edge's fade, which the row's scroll padding holds room for.
      const fade = Number.parseFloat(getComputedStyle(box).scrollPaddingInlineStart) || 0;
      const start = tab.offsetLeft - fade;
      const end = tab.offsetLeft + tab.offsetWidth + fade;
      if (start < box.scrollLeft) box.scrollLeft = start;
      else if (end > box.scrollLeft + box.clientWidth) box.scrollLeft = end - box.clientWidth;
    }
    reveal();
    let width = box.clientWidth;
    const observer = new ResizeObserver(() => {
      if (box.clientWidth < width) reveal();
      width = box.clientWidth;
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [selectedKey, selectedName]);

  // Save and Reset leave as the list matches its view again; focus that was on them goes to the current tab.
  function refocus(id: string | null) {
    const active = document.activeElement;
    if (active === document.body || active === null || actions.current?.contains(active)) tabFor(id)?.focus();
  }

  // The new view's tab takes focus before its menu opens, so the menu hands focus back to it on close: Save view, which
  // opened it, went as the list matched the new view.
  useLayoutEffect(() => {
    if (toName === null || toName !== selected) return;
    scroller.current?.querySelector<HTMLElement>(`[data-view-tab="${CSS.escape(toName)}"]`)?.focus({ preventScroll: true });
    setToName(null);
    setNaming(toName);
    setMenuFor(toName);
  }, [toName, selected]);

  async function saveInto(): Promise<boolean> {
    try {
      await onSave();
      return true;
    } catch (error) {
      saveFailed(error, tabs.find((tab) => tab.id === selected)?.name ?? null);
      return false;
    }
  }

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
    // The list goes to All, and the deleted tab took focus with it.
    tabFor(null)?.focus();
    return true;
  }

  // Pending, Save stays focusable (`aria-disabled`, not `disabled`), so focus is not dropped while it waits.
  async function save() {
    if (busy) return;
    setBusy(true);
    const on = selected;
    const done = on === null ? await saveAsNew() : await saveInto();
    setBusy(false);
    if (done && on !== null) refocus(on);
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

  // Arrows move between tabs and Enter or Space chooses one, so stepping past a tab does not load its view.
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

  return (
    <div className="flex min-w-0 max-w-full items-center gap-buttons">
      {/* Padded by the focus ring's room, as the row clips what overflows it. A phone's row is a tap tall. */}
      <div
        ref={scroller}
        data-more={more}
        onScroll={measure}
        className="scroll-fade relative -m-focus-ring scroll-px-scroll-fade flex min-w-0 items-center gap-buttons overflow-x-auto p-focus-ring [scrollbar-width:none]"
      >
        <div role="tablist" aria-label="Views" onKeyDown={onKeyDown} className="flex items-center gap-buttons">
          {tabs.map((tab) => {
            const key = keyOf(tab.id);
            const on = tab.id === selected;
            const menu = on && tab.id !== null;
            const open = menu && menuFor === tab.id;
            const element = (
              <button
                key={key}
                type="button"
                role="tab"
                data-view-tab={key}
                aria-selected={on}
                tabIndex={key === rovingKey ? 0 : -1}
                aria-describedby={[on && dirty && changedId, menu && optionsId].filter(Boolean).join(" ") || undefined}
                // Only the current saved view's tab opens a menu; the others would carry the popover's attributes too.
                aria-haspopup={menu ? "dialog" : undefined}
                aria-expanded={menu ? open : undefined}
                {...(menu ? {} : { "aria-controls": undefined })}
                onClick={() => choose(tab.id)}
                onPointerEnter={showCutName}
                className={cn(
                  "relative flex h-button max-w-view-tab shrink-0 items-center gap-inline rounded-t-item px-button-x text-view-tab text-muted-foreground hover:bg-muted hover:text-foreground aria-expanded:bg-muted max-md:h-button-hit",
                  on && "text-foreground before:absolute before:inset-x-0 before:bottom-0 before:h-view-tab-line before:bg-primary",
                )}
              >
                {/* The current tab's heavier name takes no more room than the light one: both are laid over each other. */}
                <span className="grid min-w-0">
                  <span aria-hidden className="invisible col-start-1 row-start-1 truncate text-view-tab-current">
                    {tab.name}
                  </span>
                  <span data-tab-name="" className={cn("col-start-1 row-start-1 truncate", on && "text-view-tab-current")}>
                    {tab.name}
                  </span>
                </span>
                {on && dirty && <span aria-hidden data-slot="unsaved-cue" className="size-cue shrink-0 rounded-chip bg-primary-ink" />}
                {menu && <ChevronDownIcon aria-hidden className="size-icon shrink-0 text-faint" />}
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
                onReset={phone && dirty ? reset : undefined}
                onSaveAsNew={saveAsNew}
                onDelete={() => remove(id)}
                onRename={(name) => onRename(id, name)}
              />
            );
          })}
        </div>
        {saved === undefined && !failure && <Skeleton className="h-line w-loading-value shrink-0" />}
      </div>
      {failure && <LoadError inline title="Couldn't load views" error={failure} onRetry={() => void views.refetch()} className="flex-1" />}
      <span id={changedId} hidden>
        Unsaved changes
      </span>
      <span id={optionsId} hidden>
        Opens view options
      </span>
      {dirty && (
        // A rule sets the actions apart from the tabs, and each carries an icon as the toolbar's buttons do. On a phone they
        // are as tall as the tabs, marked important over the button height set unlayered in `index.css`.
        <div ref={actions} className="flex shrink-0 items-center gap-buttons">
          <span aria-hidden className="h-line w-hairline shrink-0 bg-border" />
          {saved !== undefined && (
            <Button
              variant="ghost"
              size="sm"
              aria-disabled={busy || undefined}
              aria-label={selected === null ? undefined : "Save changes"}
              className="text-foreground! max-md:h-button-hit!"
              onClick={() => void save()}
            >
              {busy ? <LoaderCircleIcon aria-hidden className="animate-spin" /> : selected === null ? <CopyPlusIcon aria-hidden /> : <RefreshCwIcon aria-hidden />}
              {selected === null ? "Save view" : "Save"}
            </Button>
          )}
          {(!phone || selected === null) && (
            <Button variant="ghost" size="sm" aria-label="Reset changes" className="max-md:h-button-hit!" onClick={reset}>
              <RotateCcwIcon aria-hidden />
              Reset
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

// A name cut off at the tab's width shows in full on hover.
function showCutName(event: PointerEvent<HTMLButtonElement>) {
  const name = event.currentTarget.querySelector<HTMLElement>("[data-tab-name]");
  event.currentTarget.title = name && name.scrollWidth > name.clientWidth ? (name.textContent ?? "") : "";
}
