import { type EntityType, linkableTypeOf, linkableTypes, copy, type RecordHit } from "@nextrole/shared";
import type { MentionNodeAttrs } from "@tiptap/extension-mention";
import { exitSuggestion, type SuggestionOptions, type SuggestionProps } from "@tiptap/suggestion";
import { PluginKey } from "@tiptap/pm/state";
import { ReactRenderer } from "@tiptap/react";
import { type Ref, useEffect, useEffectEvent, useImperativeHandle, useRef } from "react";
import { Command, CommandList } from "@/components/ui/command";
import { useBelow } from "../../hooks/use-below";
import { useRecordIdentity } from "../../entities/use-record-identity";
import { useRecordSearch } from "../../search/api";
import { HitRow, hitValue } from "../../search/HitRow";
import { loadFailure } from "../../api/query-client";
import { useBackCloses } from "../history-layers";
import { PickerError } from "../picker/PickerMenu";
import { usePickerHighlight } from "../picker/picker-highlight";
import { pageGutter } from "../page-gutter";
import { scrollerOf } from "../page-scroller";
import { matchesChord } from "@/lib/chord";
import { menuKeys } from "../../commands/keys";

interface MentionListHandle {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface MentionListProps {
  query: string;
  exclude: string | undefined;
  command: (attrs: MentionNodeAttrs) => void;
  onClose: () => void;
  ref?: Ref<MentionListHandle>;
}

const typeOf = (hit: RecordHit) => linkableTypeOf(hit.type) as EntityType;
const mentionGap = 4;

function MentionList({ query, exclude, command, onClose, ref }: MentionListProps) {
  const touch = useBelow("md");
  const identify = useRecordIdentity();
  const found = useRecordSearch({ q: query, types: linkableTypes });
  const hits = identify ? (found.data ?? []).filter((hit) => hit.record.id !== exclude) : [];
  const values = found.current ? hits.map(hitValue) : [];
  const { highlighted, setActive } = usePickerHighlight({ ids: values, current: undefined, canCreate: false, failure: false });
  const box = useRef<HTMLDivElement>(null);

  function pick(hit: RecordHit) {
    if (!identify) return;
    const attrs: MentionNodeAttrs & { type: string } = { id: hit.record.id, type: hit.type, label: identify(typeOf(hit), hit.record).oneLine };
    command(attrs);
  }

  useImperativeHandle(ref, () => ({
    onKeyDown(event) {
      if (hits.length === 0) return false;
      const index = values.indexOf(highlighted);
      const hit = hits.find((one) => hitValue(one) === highlighted);
      const step = event.key === "ArrowDown" || matchesChord(event, menuKeys.ctrlDown) ? 1 : event.key === "ArrowUp" || matchesChord(event, menuKeys.ctrlUp) ? -1 : 0;
      if (step !== 0) {
        const next = values[(index + step + values.length) % values.length];
        if (next === undefined) return true;
        setActive(next);
        [...(box.current?.querySelectorAll("[cmdk-item]") ?? [])].find((item) => item.getAttribute("data-value") === next)?.scrollIntoView({ block: "nearest" });
        return true;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        if (hit) pick(hit);
        return true;
      }
      return false;
    },
  }));

  const failure = found.current ? null : loadFailure(found);
  const shown = hits.length > 0 || failure !== null;
  useBackCloses(shown ? 1 : 0, onClose);
  const closeOnEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    onClose();
  });
  useEffect(() => {
    if (!shown) return;
    const listening = new AbortController();
    window.addEventListener("keydown", (event) => closeOnEscape(event), { capture: true, signal: listening.signal });
    return () => listening.abort();
  }, [shown]);
  if (!shown) return null;
  return (
    <Command
      ref={box}
      shouldFilter={false}
      value={highlighted}
      onValueChange={setActive}
      label={copy.terms.mention.title.one}
      onMouseDown={(event) => event.preventDefault()}
      className="h-auto max-h-(--mention-room) w-relation-picker rounded-menu! p-menu-pad text-body shadow-md"
    >
      {failure && <PickerError error={failure} title={copy.common.components.relationPicker.searchError} />}
      <CommandList className="max-h-picker-list scroll-py-0">
        {hits.map((hit) => (
          <HitRow key={hitValue(hit)} value={hitValue(hit)} type={typeOf(hit)} record={hit.record} old={!found.current} touch={touch} onSelect={() => pick(hit)} />
        ))}
      </CommandList>
    </Command>
  );
}

interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface MentionPlacing {
  caret: { top: number; bottom: number; left: number };
  view: Area;
  natural: number;
  width: number;
  gutter: number;
  gap: number;
}

export function placeMention({ caret, view, natural, width, gutter, gap }: MentionPlacing) {
  const below = view.top + view.height - gutter - (caret.bottom + gap);
  const above = caret.top - gap - (view.top + gutter);
  const down = natural <= below || below >= above;
  const room = Math.max(0, down ? below : above);
  const top = down ? caret.bottom + gap : caret.top - gap - Math.min(natural, room);
  const left = Math.max(view.left + gutter, Math.min(caret.left, view.left + view.width - width - gutter));
  return { top, left, room };
}

function visibleArea(scroller: Element): Area {
  const view = window.visualViewport;
  const screen = view ? { left: view.offsetLeft, top: view.offsetTop, width: view.width, height: view.height } : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  if (scroller === document.documentElement) return screen;
  const box = scroller.getBoundingClientRect();
  const top = Math.max(screen.top, box.top);
  return { ...screen, top, height: Math.max(0, Math.min(screen.top + screen.height, box.bottom) - top) };
}

function place(element: HTMLElement, scroller: Element, caret: DOMRect | null | undefined) {
  if (!caret) return;
  element.style.removeProperty("--mention-room");
  const { top, left, room } = placeMention({ caret, view: visibleArea(scroller), natural: element.offsetHeight, width: element.offsetWidth, gutter: pageGutter(), gap: mentionGap });
  element.style.setProperty("--mention-room", `${room}px`);
  Object.assign(element.style, { left: `${left}px`, top: `${top}px`, visibility: "" });
}

export function mentionSuggestion(exclude: () => string | undefined): Omit<SuggestionOptions<RecordHit, MentionNodeAttrs>, "editor"> {
  const pluginKey = new PluginKey("mention");
  return {
    pluginKey,
    allowSpaces: true,
    shouldShow: ({ editor, transaction }) => (transaction.docChanged && transaction.getMeta("preventUpdate") !== true) || pluginKey.getState(editor.state)?.active === true,
    floatingUi: { strategy: "fixed" },
    render: () => {
      let renderer: ReactRenderer<MentionListHandle, MentionListProps> | undefined;
      let unmount: (() => void) | undefined;
      let caret: (() => DOMRect | null) | null | undefined;
      let listening: AbortController | undefined;
      const listProps = (props: SuggestionProps<RecordHit, MentionNodeAttrs>) => ({
        query: props.query,
        exclude: exclude(),
        command: props.command,
        onClose: () => exitSuggestion(props.editor.view, pluginKey),
      });
      return {
        onStart(props) {
          listening = new AbortController();
          const { signal } = listening;
          renderer = new ReactRenderer(MentionList, { props: listProps(props), editor: props.editor, className: "pointer-events-auto z-50" });
          const element = renderer.element;
          Object.assign(element.style, { position: "fixed", left: "0", top: "0", visibility: "hidden" });
          caret = props.clientRect;
          const scroller = scrollerOf(props.editor.view.dom);
          const update = () => place(element, scroller, caret?.());
          unmount = props.mount(element, { onPosition: update });
          window.visualViewport?.addEventListener("resize", update, { signal });
          window.visualViewport?.addEventListener("scroll", update, { signal });
        },
        onUpdate(props) {
          caret = props.clientRect;
          renderer?.updateProps(listProps(props));
        },
        onKeyDown({ event }) {
          return renderer?.ref?.onKeyDown(event) ?? false;
        },
        onExit() {
          listening?.abort();
          unmount?.();
          renderer?.destroy();
        },
      };
    },
  };
}
