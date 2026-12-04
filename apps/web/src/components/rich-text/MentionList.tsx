import { type EntityType, linkableTypeOf, linkableTypes, copy, type RecordHit } from "@nextrole/shared";
import type { MentionNodeAttrs } from "@tiptap/extension-mention";
import type { SuggestionOptions, SuggestionPositionData, SuggestionProps } from "@tiptap/suggestion";
import { ReactRenderer } from "@tiptap/react";
import { type Ref, useImperativeHandle } from "react";
import { Command, CommandList } from "@/components/ui/command";
import { useBelow } from "../../hooks/use-below";
import { useRecordIdentity } from "../../entities/use-record-identity";
import { useRecordSearch } from "../../search/api";
import { HitRow, hitValue } from "../../search/HitRow";
import { loadFailure } from "../../api/query-client";
import { PickerError } from "../picker/PickerMenu";
import { usePickerHighlight } from "../picker/picker-highlight";
import { pageGutter } from "../page-gutter";


interface MentionListHandle {
  onKeyDown: (event: KeyboardEvent) => boolean;
}

interface MentionListProps {
  query: string;
  exclude: string | undefined;
  command: (attrs: MentionNodeAttrs) => void;
  ref?: Ref<MentionListHandle>;
}

const typeOf = (hit: RecordHit) => linkableTypeOf(hit.type) as EntityType;

function MentionList({ query, exclude, command, ref }: MentionListProps) {
  const touch = useBelow("md");
  const identify = useRecordIdentity();
  const found = useRecordSearch({ q: query, types: linkableTypes });
  const hits = identify ? (found.data ?? []).filter((hit) => hit.record.id !== exclude) : [];
  const values = found.current ? hits.map(hitValue) : [];
  const { highlighted, setActive } = usePickerHighlight({ ids: values, current: undefined, canCreate: false, failure: false });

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
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        const step = event.key === "ArrowDown" ? 1 : -1;
        if (values.length > 0) setActive(values[(index + step + values.length) % values.length] as string);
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
  if (hits.length === 0 && !failure) return null;
  return (
    <Command
      shouldFilter={false}
      value={highlighted}
      onValueChange={setActive}
      label={copy.terms.mention.title.one}
      onMouseDown={(event) => event.preventDefault()}
      className="h-auto w-relation-picker rounded-menu! p-menu-pad text-body shadow-md"
    >
      {failure && <PickerError error={failure} fallback={copy.common.components.relationPicker.searchError} />}
      <CommandList className="max-h-picker-list scroll-py-0">
        {hits.map((hit) => (
          <HitRow key={hitValue(hit)} value={hitValue(hit)} type={typeOf(hit)} record={hit.record} old={!found.current} touch={touch} onSelect={() => pick(hit)} />
        ))}
      </CommandList>
    </Command>
  );
}

function place(element: HTMLElement, { x, y, strategy }: SuggestionPositionData) {
  const gutter = pageGutter();
  const left = Math.max(gutter, Math.min(x, window.innerWidth - element.offsetWidth - gutter));
  Object.assign(element.style, { position: strategy, left: `${left}px`, top: `${y}px`, visibility: "" });
}

export function mentionSuggestion(exclude: () => string | undefined): Omit<SuggestionOptions<RecordHit, MentionNodeAttrs>, "editor"> {
  return {
    allowSpaces: true,
    floatingUi: { strategy: "fixed" },
    render: () => {
      let renderer: ReactRenderer<MentionListHandle, MentionListProps> | undefined;
      let unmount: (() => void) | undefined;
      const listProps = (props: SuggestionProps<RecordHit, MentionNodeAttrs>) => ({ query: props.query, exclude: exclude(), command: props.command });
      return {
        onStart(props) {
          renderer = new ReactRenderer(MentionList, { props: listProps(props), editor: props.editor, className: "z-50" });
          const element = renderer.element;
          Object.assign(element.style, { position: "fixed", left: "0", top: "0", visibility: "hidden" });
          unmount = props.mount(element, { onPosition: (data) => place(element, data) });
        },
        onUpdate(props) {
          renderer?.updateProps(listProps(props));
        },
        onKeyDown({ event }) {
          return renderer?.ref?.onKeyDown(event) ?? false;
        },
        onExit() {
          unmount?.();
          renderer?.destroy();
        },
      };
    },
  };
}
