import { copy, isRecord, parseWidgetOptions, type RichTextDoc, stickyNoteLimits } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { SlidersHorizontalIcon, StickyNoteIcon } from "lucide-react";
import { useState } from "react";
import { CommandGroup, CommandItem } from "@/components/ui/command";
import { loadFailure } from "../../api/query-client";
import { InlineField } from "../../components/InlineField";
import { LineInput } from "../../components/LineInput";
import { inputName, nativeInput } from "../../components/native-input";
import { PickerSearch } from "../../components/picker/PickerSearch";
import {
  matchesName,
  PickerCommand,
  PickerEmpty,
  PickerError,
  PickerFooterAction,
  PickerItemName,
  PickerList,
  PickerLoading,
  PickerRetry,
  pickerGroup,
  pickerItem,
} from "../../components/picker/PickerMenu";
import { RichTextEditor } from "../../components/rich-text/RichTextEditor";
import { sameJson } from "../../entities/fields/equals";
import { usePalette } from "../../option-lists/api";
import { ColorDot } from "../../option-lists/OptionBadge";
import { colorsSlug, fieldsSectionPath } from "../../option-lists/paths";
import { defineWidgetKind, type WidgetBodyProps, type WidgetMenuProps } from "../kind";

const words = copy.dashboard.kinds.stickyNote;
const picker = copy.optionLists.picker;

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

function useNoteColor(color: string | null) {
  const palette = usePalette();
  return color === null ? undefined : palette.data?.find((entry) => entry.id === color);
}

function NoteText({ widgetId, title, options: { text }, save }: WidgetBodyProps<NoteOptions>) {
  return (
    <InlineField
      value={text}
      equals={sameJson}
      check={(next) => refusal({ text: next })}
      copy={{ key: `dashboard/${widgetId}/text`, current: true }}
      onSave={(next) => save({ text: next })}
    >
      {(control) => (
        <div data-slot="sticky-note">
          <RichTextEditor
            label={title}
            value={control.value}
            invalid={control.invalid}
            describedBy={control.describedBy}
            placeholder={words.placeholder}
            mentions={false}
            onChange={control.onChange}
          />
        </div>
      )}
    </InlineField>
  );
}

function NoteTitle({ title, options, save }: WidgetBodyProps<NoteOptions>) {
  return (
    <InlineField
      value={options.title ?? ""}
      equals={(a, b) => a.trim() === b.trim()}
      check={(next) => refusal({ title: next })}
      className="flex-1"
      onSave={(next) => save({ title: next })}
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
  const palette = usePalette();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const current = useNoteColor(color)?.id ?? null;
  const failure = loadFailure(palette);
  const item = pickerItem(touch);

  function pick(next: string | null) {
    close();
    if (next !== current) void save({ color: next });
  }

  return (
    <PickerCommand filter={matchesName} defaultValue={current ?? "default"}>
      <PickerSearch value={search} onValueChange={setSearch} name={inputName("sticky-note", "color-search")} label={picker.searchLabel(words.options.color)} placeholder={picker.search} />
      {failure && <PickerError error={failure} fallback={copy.optionLists.colors.loadError} />}
      <PickerList label={words.options.color} touch={touch}>
        <PickerEmpty />
        {!palette.data && !failure && <PickerLoading label={copy.common.loading} />}
        {failure && <PickerRetry touch={touch} onRetry={() => void palette.refetch()} />}
        <CommandGroup heading={words.options.color} className={pickerGroup}>
          <CommandItem value="default" keywords={[words.defaultColor]} data-checked={current === null} onSelect={() => pick(null)} className={item}>
            <PickerItemName name={words.defaultColor} />
          </CommandItem>
          {palette.data?.map((entry) => (
            <CommandItem key={entry.id} value={entry.id} keywords={[entry.name]} data-checked={entry.id === current} onSelect={() => pick(entry.id)} className={item}>
              <ColorDot hex={entry.color} className="size-option-dot" />
              <PickerItemName name={entry.name} />
            </CommandItem>
          ))}
        </CommandGroup>
      </PickerList>
      <PickerFooterAction
        label={words.editColors}
        icon={SlidersHorizontalIcon}
        touch={touch}
        onSelect={() => {
          close();
          void navigate({ to: fieldsSectionPath(colorsSlug) });
        }}
      />
    </PickerCommand>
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
