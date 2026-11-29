import { copy, type EntityRecord, type FieldDefinition, noteType, readNoteColor, type RichTextDoc, titleFieldOf, uuidOrNull } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRightIcon, ChevronRightIcon, PaletteIcon, StickyNoteIcon } from "lucide-react";
import type { KeyboardEvent } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { isGone } from "../../api/query-client";
import { IconButton } from "../../components/IconButton";
import { InlineField } from "../../components/InlineField";
import { isComposing, LineInput } from "../../components/LineInput";
import { Loaded } from "../../components/LoadError";
import { inputName, nativeInput } from "../../components/native-input";
import { PickerAction, pickerRow } from "../../components/picker/PickerMenu";
import { useRowWrite } from "../../components/RowActions";
import { RichTextEditor } from "../../components/rich-text/RichTextEditor";
import { recordQuery, useUpdateEntity } from "../../entities/api";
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
import { NoColorMark, noColor, PaletteSwatches } from "../../option-lists/PalettePicker";
import { SubViewHeader, SubViews } from "../../lists/SubViews";
import { markableNote } from "../../notes/use-mark-done";
import { WhenText } from "../../notes/WhenText";
import { defineWidgetKind, type WidgetBodyProps, type WidgetMenuProps } from "../kind";
import { WidgetEmpty } from "../WidgetEmpty";

const words = copy.dashboard.kinds.stickyNote;

const colorWords = copy.optionLists.colors;

const titleField = titleFieldOf(noteType) as FieldDefinition;

const bodyField = noteType.fields.find((field) => field.key === "body") as FieldDefinition;

interface NoteOptions extends Record<string, unknown> {
  note: string | null;
}

function useShownNote(id: string | null) {
  const query = useQuery({ ...recordQuery(noteType, id ?? ""), enabled: id !== null });
  return id === null || isGone(query.error) ? null : query;
}

function leaveOnEscape(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Escape" || isComposing(event)) return;
  event.stopPropagation();
  const cell = event.currentTarget.closest<HTMLElement>("[data-slot=dashboard-widget]");
  if (cell) cell.focus({ preventScroll: true });
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function NoteBody({ title, options: { note }, openMenu }: WidgetBodyProps<NoteOptions>) {
  const query = useShownNote(note);
  if (!query) return <NoteGone openMenu={openMenu} />;
  return (
    <Loaded query={query} title={words.loadError} inline className="p-card" loading={<NoteLoading />}>
      {(record) => (
        <>
          <NoteText key={record.id} record={record} label={title} />
          <NoteWhen record={record} />
        </>
      )}
    </Loaded>
  );
}

function NoteGone({ openMenu }: Pick<WidgetBodyProps, "openMenu">) {
  return (
    <WidgetEmpty title={words.gone.title} description={words.gone.description}>
      <Button variant="outline" onClick={() => openMenu("note")}>
        <StickyNoteIcon />
        {words.choose}
      </Button>
    </WidgetEmpty>
  );
}

function NoteLoading() {
  return (
    <div role="status" aria-label={copy.common.loadingLabel} className="flex flex-col gap-rows p-card">
      <Skeleton className="h-loading-name w-full" />
      <Skeleton className="h-loading-name w-loading-short" />
    </div>
  );
}

function NoteText({ record, label }: { record: EntityRecord; label: string }) {
  const save = useSaveEntityField(noteType, record.id);
  return (
    <InlineField
      value={(record.values[bodyField.key] as RichTextDoc | null) ?? null}
      equals={(a, b) => sameFieldValue(bodyField, a, b)}
      check={(next) => checkEntityField(noteType, bodyField, next)}
      copy={{ key: fieldCopyKey(noteType, record.id, bodyField), current: true }}
      keepsFocus
      className="[&>[role=alert]]:px-card [&>[role=alert]]:pb-rich-text-y"
      onSave={(next) => save(bodyField, next)}
    >
      {(control) => (
        // biome-ignore lint/a11y/noStaticElementInteractions: it only hears Escape bubbling up from the note's text box.
        <div data-slot="sticky-note" onKeyDown={leaveOnEscape}>
          <RichTextEditor
            label={label}
            value={control.value}
            invalid={control.invalid}
            describedBy={control.describedBy}
            placeholder={bodyField.placeholder ?? bodyField.label}
            recordId={record.id}
            capped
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
  if (query && !query.error) return <Skeleton aria-hidden className="h-loading-name w-loading-short" />;
  return (
    <span aria-hidden className="min-w-0 truncate text-card-title">
      {title}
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
  return <IconButton label={words.open(title)} tooltip={words.openIn(noteType.labels.title.many)} icon={ArrowUpRightIcon} to={recordPath(noteType, query.data.id)} />;
}

function NoteMenu({ options: { note }, touch, close, openMenu }: WidgetMenuProps<NoteOptions>) {
  const record = useShownNote(note)?.data;
  const choose = (
    <PickerAction
      label={words.choose}
      icon={StickyNoteIcon}
      touch={touch}
      onSelect={() => {
        close();
        openMenu("note");
      }}
    />
  );
  if (!record) return choose;
  return (
    <SubViews<"color">
      touch={touch}
      list={(openView) => (
        <div className="flex flex-col">
          {choose}
          <NoteColorItem record={record} touch={touch} onOpen={() => openView("color")} />
        </div>
      )}
    >
      {(_, back) => (
        <>
          <SubViewHeader title={colorWords.choose} onBack={back} />
          <NoteColorSwatches record={record} touch={touch} onPicked={close} />
        </>
      )}
    </SubViews>
  );
}

function NoteColorItem({ record, touch, onOpen }: { record: EntityRecord; touch: boolean; onOpen: () => void }) {
  const palette = usePalette();
  const color = readNoteColor(record.values.color);
  const current = color === null ? undefined : palette.data?.find((one) => one.id === color);
  return (
    <button type="button" data-slot="picker-action" onClick={onOpen} className={cn(pickerRow(touch), "shrink-0")}>
      <PaletteIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
      <span className="min-w-0 flex-1 truncate">{copy.records.notes.color}</span>
      <span className="flex min-w-0 items-center gap-option-dot-gap text-muted-foreground">
        {current ? <ColorDot hex={current.color} className="size-option-dot" /> : <NoColorMark className="size-option-dot" />}
        <span className="min-w-0 truncate">{current?.name ?? colorWords.none}</span>
      </span>
      <ChevronRightIcon aria-hidden className="size-icon shrink-0 opacity-menu-icon" />
    </button>
  );
}

function NoteColorSwatches({ record, touch, onPicked }: { record: EntityRecord; touch: boolean; onPicked: () => void }) {
  const { mutateAsync } = useUpdateEntity(noteType);
  const write = useRowWrite();
  const color = readNoteColor(record.values.color);
  return (
    <div className="p-swatch-gap">
      <PaletteSwatches
        value={color ?? noColor}
        none={colorWords.none}
        touch={touch}
        onChange={(next) => {
          const picked = next === noColor ? null : next;
          onPicked();
          if (picked !== color) write.run(() => mutateAsync({ id: record.id, values: { color: picked } }), copy.records.notes.coloring.error);
        }}
      />
    </div>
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
  span: 1,
  several: true,
  opensOnAdd: true,
  options: {
    note: { title: words.choose, ask: true, Picker: NotePicker, read: uuidOrNull },
  },
  useTint,
  Heading: NoteHeading,
  Action: OpenNote,
  Menu: NoteMenu,
  Body: NoteBody,
});
