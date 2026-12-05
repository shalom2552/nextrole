import { copy, type EntityRecord, type FieldDefinition, isArchived, noteType, readNoteColor, type RichTextDoc, titleFieldOf, uuidOrNull } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { StickyNoteIcon } from "lucide-react";
import { type CSSProperties, type FocusEvent, type KeyboardEvent, type MouseEvent, type RefObject, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isGone } from "../../api/query-client";
import { InlineField } from "../../components/InlineField";
import { isComposing, LineInput } from "../../components/LineInput";
import { Loaded } from "../../components/LoadError";
import { inputName, nativeInput } from "../../components/native-input";
import { PickerCommand, PickerItemName, PickerList } from "../../components/picker/PickerMenu";
import { useRowWrite } from "../../components/RowActions";
import { RichTextEditor, type RichTextEditorHandle } from "../../components/rich-text/RichTextEditor";
import { SkeletonLines } from "../../components/SkeletonLines";
import { recordQuery } from "../../entities/api";
import { checkEntityField, fieldCopyKey, useSaveEntityField } from "../../entities/EntityInlineField";
import { sameFieldValue } from "../../entities/fields/kinds";
import { recordPath } from "../../entities/paths";
import { useMinuteClock } from "../../hooks/use-minute-clock";
import { useToday } from "../../hooks/use-today";
import { whenLine } from "../../notes/note-cards";
import { NotePicker } from "../../notes/NotePicker";
import { MarkDoneButton } from "../../notes/MarkDoneButton";
import { usePalette } from "../../option-lists/api";
import { usePaletteHex } from "../../option-lists/colors";
import { ColorDot } from "../../option-lists/OptionBadge";
import { NoColorMark, PaletteColors } from "../../option-lists/PalettePicker";
import { SubViewHeader, SubViewItem, SubViews } from "../../lists/SubViews";
import { useSetNoteColor } from "../../notes/note-color";
import { markableNote } from "../../notes/use-mark-done";
import { WhenText } from "../../notes/WhenText";
import { NoChoice } from "../WidgetOptionsMenu";
import { defineWidgetKind, type WidgetBodyProps, type WidgetMenuProps } from "../kind";
import { useKeepHeight } from "../landed";
import { WidgetLoadingBox } from "../WidgetLoading";
import { WidgetEmpty } from "../WidgetEmpty";
import { OpenButton } from "../OpenButton";

const words = copy.dashboard.kinds.stickyNote;

const colorWords = copy.optionLists.colors;

const colorView = "color";

const noteRow = "note";

const titleField = titleFieldOf(noteType) as FieldDefinition;

const bodyField = noteType.fields.find((field) => field.key === "body") as FieldDefinition;

interface NoteOptions extends Record<string, unknown> {
  note: string | null;
}

function useShownNote(id: string | null) {
  const query = useQuery({ ...recordQuery(noteType, id ?? ""), enabled: id !== null });
  return id === null || isGone(query.error) || (query.data && isArchived(query.data)) ? null : query;
}

function leaveOnEscape(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Escape" || isComposing(event)) return;
  event.stopPropagation();
  const cell = event.currentTarget.closest<HTMLElement>("[data-slot=dashboard-widget]");
  if (cell) cell.focus({ preventScroll: true });
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function focusFromBlank(event: MouseEvent<HTMLDivElement>, text: RefObject<RichTextEditorHandle | null>) {
  if (!(event.target instanceof Element) || event.target.closest("[contenteditable], [role=toolbar]") || !text.current) return;
  event.preventDefault();
  text.current.focusEnd();
}

function NoteBody({ title, options: { note }, openMenu }: WidgetBodyProps<NoteOptions>) {
  const query = useShownNote(note);
  if (!query) return <NoteGone openMenu={openMenu} />;
  return (
    <Loaded query={query} title={words.loadError} loading={<NoteLoading />}>
      {(record) => <NoteLanded record={record} label={title} />}
    </Loaded>
  );
}

function NoteGone({ openMenu }: Pick<WidgetBodyProps, "openMenu">) {
  const keep = useKeepHeight();
  return (
    <div ref={keep}>
      <WidgetEmpty title={words.gone.title} description={words.gone.description}>
        <Button variant="outline" onClick={() => openMenu("note")}>
          <StickyNoteIcon />
          {words.choose}
        </Button>
      </WidgetEmpty>
    </div>
  );
}

function NoteLanded({ record, label }: { record: EntityRecord; label: string }) {
  const keep = useKeepHeight();
  return (
    <div ref={keep} className="flex flex-1 flex-col">
      <NoteText key={record.id} record={record} label={label} />
      <NoteWhen record={record} />
    </div>
  );
}

function NoteLoading() {
  return (
    <WidgetLoadingBox className="p-card">
      <div role="status" aria-label={copy.common.loadingLabel}>
        <SkeletonLines />
      </div>
    </WidgetLoadingBox>
  );
}

function NoteText({ record, label }: { record: EntityRecord; label: string }) {
  const save = useSaveEntityField(noteType, record.id);
  const text = useRef<RichTextEditorHandle>(null);
  const [held, setHeld] = useState<number | null>(null);
  const hold = (event: FocusEvent<HTMLDivElement>) => {
    if (held === null) setHeld(event.currentTarget.querySelector<HTMLElement>("[data-capped]")?.getBoundingClientRect().height ?? null);
  };
  const release = (event: FocusEvent<HTMLDivElement>) => {
    if (!(event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))) setHeld(null);
  };
  return (
    <InlineField
      value={(record.values[bodyField.key] as RichTextDoc | null) ?? null}
      equals={(a, b) => sameFieldValue(bodyField, a, b)}
      check={(next) => checkEntityField(noteType, bodyField, next)}
      copy={{ key: fieldCopyKey(noteType, record.id, bodyField), current: true }}
      keepsFocus
      className="flex flex-1 flex-col [&>[role=alert]]:px-card [&>[role=alert]]:pb-rich-text-y"
      onSave={(next) => save(bodyField, next)}
    >
      {(control) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: it hears Escape from the note's text box, and a press on its blank part moves focus into that box, which keys already reach; focus inside holds its height.
        <div
          data-slot="sticky-note"
          data-held={held === null ? undefined : ""}
          style={held === null ? undefined : ({ "--note-held": `${held}px` } as CSSProperties)}
          className="flex flex-1 cursor-text flex-col"
          onKeyDown={leaveOnEscape}
          onMouseDown={(event) => focusFromBlank(event, text)}
          onFocus={hold}
          onBlur={release}
        >
          <RichTextEditor
            ref={text}
            label={label}
            value={control.value}
            invalid={control.invalid}
            describedBy={control.describedBy}
            placeholder={bodyField.placeholder ?? bodyField.label}
            recordId={record.id}
            capped
            className="flex-1"
            onChange={control.onChange}
          />
        </div>
      )}
    </InlineField>
  );
}

function NoteWhen({ record }: { record: EntityRecord }) {
  const line = whenLine(record.values, useToday(), useMinuteClock());
  const note = markableNote(record);
  if (!line) return null;
  return (
    <div className="flex min-h-option-row items-center gap-buttons border-t px-card">
      <WhenText line={line} className="flex-1" />
      {note && (
        <span data-slot="widget-row-actions" className="flex shrink-0 items-center">
          <MarkDoneButton note={note} />
        </span>
      )}
    </div>
  );
}

function NoteHeading({ title, options: { note } }: WidgetBodyProps<NoteOptions>) {
  const query = useShownNote(note);
  if (query?.data) return <NoteTitle key={query.data.id} record={query.data} name={title} />;
  if (query && !query.error) return <Skeleton aria-hidden className="h-loading-line w-loading-short" />;
  return (
    <span aria-hidden className="min-w-0 truncate text-card-title">
      {words.title}
    </span>
  );
}

function NoteTitle({ record, name }: { record: EntityRecord; name: string }) {
  const save = useSaveEntityField(noteType, record.id);
  const saved = String(record.values[titleField.key] ?? "");
  return (
    <InlineField
      value={saved}
      equals={(a, b) => sameFieldValue(titleField, a, b)}
      check={(next) => checkEntityField(noteType, titleField, next)}
      keepsFocus
      className="flex-1"
      onSave={(next) => (next.trim() === "" ? null : save(titleField, next))}
    >
      {(control) => (
        <LineInput
          id={control.id}
          name={inputName("sticky-note", "title")}
          {...nativeInput.text}
          data-widget-title=""
          value={control.value}
          placeholder={saved}
          aria-label={words.titleLabel(name)}
          aria-invalid={control.invalid || undefined}
          aria-describedby={control.describedBy}
          onChange={(event) => control.onChange(event.target.value)}
        />
      )}
    </InlineField>
  );
}

function OpenNote({ title, options: { note } }: WidgetBodyProps<NoteOptions>) {
  const query = useShownNote(note);
  if (!query?.data) return null;
  return <OpenButton title={title} words={words} to={recordPath(noteType, query.data.id)} where={noteType.labels.title.many} />;
}

function NoteMenu({ title, options: { note }, touch, close, openOption }: WidgetMenuProps<NoteOptions>) {
  const shown = useShownNote(note);
  const record = shown?.data;
  const chosen = record ? <PickerItemName name={String(record.values[titleField.key] ?? "")} /> : shown === null ? <NoChoice value={note} /> : undefined;
  return (
    <SubViews<typeof colorView>
      touch={touch}
      returnTo="[cmdk-list]"
      list={(openView) => (
        <PickerCommand>
          <PickerList label={copy.dashboard.settings(title)} touch={touch}>
            <SubViewItem
              id={noteRow}
              label={noteType.labels.title.one}
              value={chosen}
              touch={touch}
              onOpen={() => openOption("note")}
            />
            {record && <NoteColorItem record={record} touch={touch} onOpen={() => openView(colorView)} />}
          </PickerList>
        </PickerCommand>
      )}
    >
      {(_, back) =>
        record && (
          <>
            <SubViewHeader title={colorWords.choose} onBack={back} />
            <NoteColorSwatches record={record} onPicked={close} />
          </>
        )
      }
    </SubViews>
  );
}

function NoteColorItem({ record, touch, onOpen }: { record: EntityRecord; touch: boolean; onOpen: () => void }) {
  const palette = usePalette();
  const color = readNoteColor(record.values.color);
  const current = color === null ? undefined : palette.data?.find((one) => one.id === color);
  return (
    <SubViewItem
      id={colorView}
      label={copy.records.notes.color}
      value={
        <>
          {current ? <ColorDot hex={current.color} className="size-option-dot" /> : <NoColorMark className="size-option-dot" />}
          <PickerItemName name={current?.name ?? colorWords.none} />
        </>
      }
      touch={touch}
      onOpen={onOpen}
    />
  );
}

function NoteColorSwatches({ record, onPicked }: { record: EntityRecord; onPicked: () => void }) {
  const setColor = useSetNoteColor();
  const write = useRowWrite();
  const color = readNoteColor(record.values.color);
  return (
    <PaletteColors
      value={color}
      onPick={(picked) => {
        onPicked();
        if (picked !== color) setColor(record.id, picked, write);
      }}
    />
  );
}

function useTint({ note }: NoteOptions): string | undefined {
  const query = useShownNote(note);
  return usePaletteHex()(readNoteColor(query?.data?.values.color));
}

export default defineWidgetKind<NoteOptions>({
  slug: "stickyNote",
  icon: StickyNoteIcon,
  words,
  width: 1,
  several: true,
  options: {
    note: { title: words.choose, ask: true, Picker: NotePicker, read: uuidOrNull },
  },
  useTint,
  Heading: NoteHeading,
  Action: OpenNote,
  Menu: NoteMenu,
  Body: NoteBody,
});
