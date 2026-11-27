import { cleanTitle, copy, isRecord, parseWidgetOptions, type RichTextDoc, stickyNoteLimits, stickyNoteText } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { SlidersHorizontalIcon, StickyNoteIcon } from "lucide-react";
import { type KeyboardEvent, useId } from "react";
import { cn } from "@/lib/utils";
import { InlineField } from "../../components/InlineField";
import { isComposing, LineInput } from "../../components/LineInput";
import { inputName, nativeInput } from "../../components/native-input";
import { MenuRule, PickerAction } from "../../components/picker/PickerMenu";
import { RichTextEditor } from "../../components/rich-text/RichTextEditor";
import { sameJson } from "../../entities/fields/equals";
import { usePalette } from "../../option-lists/api";
import { noColor, PaletteSwatches } from "../../option-lists/PalettePicker";
import { colorsSlug, fieldsSectionPath } from "../../option-lists/paths";
import { defineWidgetKind, type WidgetBodyProps, type WidgetMenuProps } from "../kind";

const words = copy.dashboard.kinds.stickyNote;

const nearFull = stickyNoteLimits.text * 0.9;

interface NoteOptions extends Record<string, unknown> {
  text: RichTextDoc | null;
  color: string | null;
  title: string | null;
}

const textOrNull = (stored: unknown) => (typeof stored === "string" ? stored : null);

const refusal = (options: Partial<NoteOptions>) => {
  const parsed = parseWidgetOptions("stickyNote", options);
  return parsed.ok ? null : parsed.message;
};

function noteLength(text: RichTextDoc | null): number {
  const parsed = stickyNoteText(text);
  return parsed.ok && parsed.value ? parsed.value.text.length : 0;
}

function useNoteColor(color: string | null) {
  const palette = usePalette();
  return color === null ? undefined : palette.data?.find((entry) => entry.id === color);
}

function leaveOnEscape(event: KeyboardEvent<HTMLDivElement>) {
  if (event.key !== "Escape" || isComposing(event)) return;
  event.stopPropagation();
  const cell = event.currentTarget.closest<HTMLElement>("[data-slot=dashboard-widget]");
  if (cell) cell.focus({ preventScroll: true });
  else if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
}

function NoteText({ widgetId, title, options: { text }, save }: WidgetBodyProps<NoteOptions>) {
  const countId = useId();
  return (
    <InlineField
      value={text}
      equals={sameJson}
      check={(next) => refusal({ text: next })}
      copy={{ key: `dashboard/${widgetId}/text`, current: true }}
      keepsFocus
      className="[&>[role=alert]]:px-card [&>[role=alert]]:pb-rich-text-y"
      onSave={(next) => refusal({ text: next }) ?? save({ text: next }).then(() => null)}
    >
      {(control) => {
        const length = noteLength(control.value);
        const over = length > stickyNoteLimits.text;
        const counted = length >= nearFull;
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: it only hears Escape bubbling up from the note's text box.
          <div data-slot="sticky-note" data-over={over || undefined} onKeyDown={leaveOnEscape}>
            <RichTextEditor
              label={title}
              value={control.value}
              invalid={control.invalid || over}
              describedBy={[control.describedBy, counted ? countId : undefined].filter(Boolean).join(" ") || undefined}
              placeholder={words.placeholder}
              mentions={false}
              capped
              onChange={control.onChange}
            />
            {counted && (
              <p id={countId} data-slot="note-count" className={cn("px-card pb-rich-text-y text-right text-caption tabular-nums", over ? "text-destructive" : "text-muted-foreground")}>
                {words.count(length, stickyNoteLimits.text)}
              </p>
            )}
          </div>
        );
      }}
    </InlineField>
  );
}

function NoteTitle({ title, options, save }: WidgetBodyProps<NoteOptions>) {
  return (
    <InlineField
      value={options.title ?? ""}
      equals={(a, b) => cleanTitle(a) === cleanTitle(b)}
      check={(next) => refusal({ title: next })}
      keepsFocus
      className="flex-1"
      onSave={(next) => save({ title: next }).then(() => null)}
    >
      {(control) => (
        <LineInput
          id={control.id}
          name={inputName("sticky-note", "title")}
          {...nativeInput.text}
          data-widget-title=""
          maxLength={stickyNoteLimits.title}
          value={control.value}
          placeholder={options.title === null ? title : words.title}
          aria-label={words.titleLabel(title)}
          aria-invalid={control.invalid || undefined}
          aria-describedby={control.describedBy}
          onChange={(event) => control.onChange(event.target.value)}
        />
      )}
    </InlineField>
  );
}

function NoteColor({ options: { color }, save, touch, close }: WidgetMenuProps<NoteOptions>) {
  const navigate = useNavigate();
  const current = useNoteColor(color)?.id ?? null;

  function pick(next: string) {
    close();
    const chosen = next === noColor ? null : next;
    if (chosen !== current) void save({ color: chosen });
  }

  return (
    <div className="flex flex-col">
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
    text: { read: (stored) => (isRecord(stored) && stored.type === "doc" ? (stored as RichTextDoc) : null) },
    color: { read: textOrNull },
    title: { read: textOrNull },
  },
  useTint: ({ color }) => useNoteColor(color)?.color,
  Heading: NoteTitle,
  Menu: NoteColor,
  Body: NoteText,
});
