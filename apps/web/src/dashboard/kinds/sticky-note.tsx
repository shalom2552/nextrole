import { copy, type EntityRecord, type FieldDefinition, noteType, type RichTextDoc, titleFieldOf, uuidOrNull } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { ArrowUpRightIcon, CheckIcon, SlidersHorizontalIcon, StickyNoteIcon } from "lucide-react";
import { type KeyboardEvent, useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { isGone } from "../../api/query-client";
import { IconButton } from "../../components/IconButton";
import { InlineField } from "../../components/InlineField";
import { isComposing, LineInput } from "../../components/LineInput";
import { Loaded } from "../../components/LoadError";
import { inputName, nativeInput } from "../../components/native-input";
import { MenuRule, PickerAction } from "../../components/picker/PickerMenu";
import { RichTextEditor } from "../../components/rich-text/RichTextEditor";
import { RowActionButton, useRowWrite } from "../../components/RowActions";
import { recordQuery } from "../../entities/api";
import { checkEntityField, fieldCopyKey, useSaveEntityField } from "../../entities/EntityInlineField";
import { sameFieldValue } from "../../entities/fields/kinds";
import { recordPath } from "../../entities/paths";
import { useMinuteClock } from "../../hooks/use-minute-clock";
import { useToday } from "../../hooks/use-today";
import { whenLine } from "../../notes/note-cards";
import { NotePicker } from "../../notes/NotePicker";
import { type MarkableNote, markableNote, useMarkDone } from "../../notes/use-mark-done";
import { WhenText } from "../../notes/WhenText";
import { usePalette } from "../../option-lists/api";
import { noColor, PaletteSwatches } from "../../option-lists/PalettePicker";
import { colorsSlug, fieldsSectionPath } from "../../option-lists/paths";
import { defineWidgetKind, type WidgetBodyProps, type WidgetMenuProps } from "../kind";
import { WidgetEmpty } from "../WidgetEmpty";

const words = copy.dashboard.kinds.stickyNote;

const doneWords = copy.records.notes.markDone;

const titleField = titleFieldOf(noteType) as FieldDefinition;

const bodyField = noteType.fields.find((field) => field.key === "body") as FieldDefinition;

interface NoteOptions extends Record<string, unknown> {
  note: string | null;
  color: string | null;
}

function useNoteColor(color: string | null) {
  const palette = usePalette();
  return color === null ? undefined : palette.data?.find((entry) => entry.id === color);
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
    <div data-slot="sticky-note-when" className="flex min-h-option-row items-center gap-buttons border-t px-card">
      <WhenText line={line} className="flex-1" />
      {note && (
        <span data-slot="widget-row-actions" className="flex shrink-0 items-center">
          <NoteDone note={note} />
        </span>
      )}
    </div>
  );
}

function NoteDone({ note }: { note: MarkableNote }) {
  const markDone = useMarkDone();
  const write = useRowWrite();
  const button = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    const own = button.current;
    const cell = own?.closest<HTMLElement>("[data-slot=dashboard-widget]");
    return () => {
      if (own === document.activeElement) queueMicrotask(() => cell?.isConnected && !cell.contains(document.activeElement) && cell.focus({ preventScroll: true }));
    };
  }, []);
  return (
    <RowActionButton
      ref={button}
      write={write}
      action="done"
      icon={CheckIcon}
      tooltip={doneWords.tooltip}
      label={doneWords.label(note.title)}
      onPress={() => write.run(() => markDone(note), doneWords.error)}
    />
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

function NoteMenu({ options: { color }, save, touch, close, openMenu }: WidgetMenuProps<NoteOptions>) {
  const navigate = useNavigate();
  const current = useNoteColor(color)?.id ?? null;

  function pick(next: string) {
    close();
    const chosen = next === noColor ? null : next;
    if (chosen !== current) void save({ color: chosen });
  }

  return (
    <div className="flex flex-col">
      <PickerAction
        label={words.choose}
        icon={StickyNoteIcon}
        touch={touch}
        onSelect={() => {
          close();
          openMenu("note");
        }}
      />
      <MenuRule />
      <p className="px-picker-item-x pt-picker-x pb-swatch-gap text-menu-note text-muted-foreground">{words.options.color}</p>
      <div className="px-picker-item-x">
        <PaletteSwatches value={current ?? noColor} onChange={pick} none={words.defaultColor} touch={touch} />
      </div>
      <MenuRule />
      <PickerAction
        label={words.editColors}
        icon={SlidersHorizontalIcon}
        touch={touch}
        onSelect={() => {
          close();
          void navigate({ to: fieldsSectionPath(colorsSlug) });
        }}
      />
    </div>
  );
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
    color: { read: uuidOrNull },
  },
  useTint: ({ color }) => useNoteColor(color)?.color,
  Heading: NoteHeading,
  Action: OpenNote,
  Menu: NoteMenu,
  Body: NoteBody,
});
