import {
  copy,
  type DayTime,
  dayOnlyAt,
  localInstant,
  type DeclaredFieldKind,
  type EntityValues,
  type FieldDefinition,
  type FieldOfKind,
  type FollowUp,
  fixedValuesOf,
  isRecord,
  isSalaryPeriod,
  paletteList,
  parseFieldValue,
  readDate,
  readFollowUp,
  type RelatedRecord,
  type RichTextDoc,
  type SalaryPeriod,
  salaryPeriods,
  whenDay,
} from "@nextrole/shared";
import { ExternalLinkIcon, MailIcon, PhoneIcon, XIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { type ChangeEvent, type ComponentProps, type ReactElement, type Ref, useCallback, useRef, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { ChoicePicker } from "../../components/ChoiceField";
import { DateBox } from "../../components/DateBox";
import { NumberBox, parseNumber } from "../../components/NumberBox";
import { IconButton } from "../../components/IconButton";
import { LineInput } from "../../components/LineInput";
import { SegmentedControl } from "../../components/SegmentedControl";
import { RichTextEditor } from "../../components/rich-text/RichTextEditor";
import { inputName, nativeInput } from "../../components/native-input";
import { PickerTrigger } from "../../components/picker/PickerTrigger";
import { useListDefinition } from "../../option-lists/api";
import { OptionPicker } from "../../option-lists/OptionPicker";
import { PaletteSelect } from "../../option-lists/PalettePicker";
import { useToday } from "../../hooks/use-today";
import { formatTime } from "./day";
import { bareUrl, contactHref, linkText } from "./href";

interface FieldControlProps<K extends DeclaredFieldKind> {
  id: string;
  name: string;
  field: FieldOfKind<K>;
  value: unknown;
  saved?: unknown;
  invalid: boolean;
  placeholder?: string;
  describedBy?: string;
  required?: boolean;
  inPlace?: boolean;
  recordId?: string;
  related?: Record<string, RelatedRecord>;
  onRelated?: (record: RelatedRecord) => void;
  values?: EntityValues;
  tint?: string;
  document?: boolean;
  draft?: boolean;
  onChange: (value: unknown) => void;
  onCommit?: (value: unknown) => Promise<boolean>;
}

export type FieldControl<K extends DeclaredFieldKind> = (props: FieldControlProps<K>) => ReactElement;

export const fromText = (text: string) => (text === "" ? null : text);
export const asText = (value: unknown) => (typeof value === "string" ? value : "");

export function TextControl({ id, name, value, invalid, placeholder, describedBy, onChange }: FieldControlProps<"text">) {
  return (
    <LineInput
      id={id}
      name={name}
      {...nativeInput.text}
      value={asText(value)}
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => onChange(fromText(event.target.value))}
    />
  );
}

export function LongTextControl({ id, name, value, invalid, placeholder, describedBy, onChange }: FieldControlProps<"longText">) {
  return (
    <Textarea
      id={id}
      name={name}
      {...nativeInput.longText}
      className="resize-none"
      value={asText(value)}
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => onChange(fromText(event.target.value))}
    />
  );
}

export function RichTextControl({ field, value, invalid, describedBy, placeholder, inPlace, recordId, tint, document, onChange, onCommit }: FieldControlProps<"richText">) {
  return (
    <RichTextEditor
      label={field.label}
      tint={tint}
      document={document}
      invalid={invalid}
      describedBy={describedBy}
      value={(value as RichTextDoc | null) ?? null}
      placeholder={placeholder}
      recordId={recordId}
      className={inPlace ? undefined : "bg-field-fill"}
      onChange={onChange}
      onCommit={onCommit ? (next) => void onCommit(next) : undefined}
    />
  );
}

export const numberOf = (value: unknown) => (typeof value === "number" ? value : null);

const localNumber = (value: number) => value.toLocaleString();

export function NumberControl({ id, name, field, value, invalid, placeholder, describedBy, onChange }: FieldControlProps<"number">) {
  return (
    <NumberBox
      id={id}
      name={name}
      {...(field.whole ? nativeInput.integer : nativeInput.decimal)}
      className="w-input-number"
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      value={numberOf(value)}
      parse={parseNumber}
      display={field.whole ? localNumber : undefined}
      onChange={onChange}
    />
  );
}

const firstPeriod = salaryPeriods.values[0]?.value as SalaryPeriod;

export function SalaryControl({ id, name, field, value, invalid, placeholder, describedBy, onChange, onCommit }: FieldControlProps<"salary">) {
  const salary = isRecord(value) ? value : {};
  const amount = numberOf(salary.amount);
  const [waiting, setWaiting] = useState<SalaryPeriod>(() => (isSalaryPeriod(salary.period) ? salary.period : firstPeriod));
  const period = isSalaryPeriod(salary.period) ? salary.period : waiting;

  function typeAmount(typed: number | null) {
    setWaiting(period);
    onChange(typed === null ? null : { amount: typed, period });
  }

  const periodLabel = copy.records.fields.salaryPeriod(field.label);

  function pickPeriod(next: SalaryPeriod) {
    setWaiting(next);
    if (amount !== null) void (onCommit ?? onChange)({ amount, period: next });
  }

  return (
    <div data-slot="salary-input" data-empty={amount === null || undefined} className="flex min-w-0 items-center gap-inline">
      <NumberBox
        id={id}
        name={name}
        {...nativeInput.decimal}
        className="w-auto min-w-0 field-sizing-content"
        value={amount}
        parse={parseNumber}
        display={localNumber}
        placeholder={placeholder}
        hint={copy.records.fields.amountPlaceholder}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={typeAmount}
      />
      <ChoicePicker
        label={periodLabel}
        value={period}
        choices={salaryPeriods.values}
        onPick={(next) => {
          if (next !== null && next !== period) pickPeriod(next);
        }}
        trigger={(open) => (
          <PickerTrigger
            role="combobox"
            aria-label={periodLabel}
            aria-expanded={open}
            text={salaryPeriods.values.find((entry) => entry.value === period)?.label}
            placeholder={periodLabel}
            className="w-auto shrink-0"
          />
        )}
      />
    </div>
  );
}

const pad = (part: number) => String(part).padStart(2, "0");

export function localDateTime(value: unknown): string {
  if (typeof value !== "string") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const fromLocalDateTime = (text: string): string | null => (text === "" ? null : new Date(text).toISOString());

interface DateTimeInputProps extends Pick<ComponentProps<"input">, "onFocus" | "onBlur" | "onKeyDown"> {
  ref?: Ref<HTMLInputElement>;
  id: string;
  name: string;
  value: unknown;
  max?: string;
  invalid: boolean;
  describedBy?: string;
  onChange: (value: string | null) => void;
}

export function DateTimeInput({ ref, id, name, value, max, invalid, describedBy, onChange, onFocus, onBlur, onKeyDown }: DateTimeInputProps) {
  return (
    <Input
      ref={ref}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      id={id}
      name={name}
      type="datetime-local"
      className="w-auto max-w-full"
      max={max && localDateTime(max)}
      value={localDateTime(value)}
      data-empty={localDateTime(value) === "" || undefined}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => onChange(fromLocalDateTime(event.target.value))}
    />
  );
}

const filled = (box: HTMLInputElement) => box.value !== "" && (box.type !== "date" || Number(box.value.slice(0, 4)) >= 1000);

export function usePicks(onPick: ((text: string) => void) | undefined) {
  const box = useRef<HTMLInputElement>(null);
  const keyed = useRef(false);
  const pick = useRef(onPick);
  pick.current = onPick;
  const ref = useCallback((input: HTMLInputElement | null) => {
    box.current = input;
    if (!input) return;
    const changed = () => {
      if (pick.current && !keyed.current && filled(input)) pick.current(input.value);
    };
    input.addEventListener("change", changed);
    return () => {
      box.current = null;
      input.removeEventListener("change", changed);
    };
  }, []);
  return {
    box,
    ref,
    onKeyDown: () => {
      keyed.current = true;
    },
    onBlur: () => {
      keyed.current = false;
    },
  };
}

interface DateControlProps extends FieldControlProps<"date"> {
  min?: string;
  max?: string;
  picksSave?: boolean;
  onLeave?: () => void;
}

export function DateControl({ id, name, field, value, invalid, placeholder, describedBy, required, inPlace, min, max, picksSave, onChange, onCommit, onLeave }: DateControlProps) {
  const [focused, setFocused] = useState(false);
  const today = useToday();
  const shown = field.time ? localDateTime(value) : asText(value);
  const fromBox = (text: string) => (field.time ? fromLocalDateTime(text) : fromText(text));
  const picks = usePicks(picksSave ? (text) => void (onCommit ?? onChange)(fromBox(text)) : undefined);
  const focus = {
    onFocus: () => setFocused(true),
    onBlur: () => {
      setFocused(false);
      picks.onBlur();
      onLeave?.();
    },
    onKeyDown: picks.onKeyDown,
  };
  const read = inPlace && shown !== "" && !invalid ? readDate(field.time ? String(value) : shown, today, { time: field.time }) : null;
  const text = read ?? (inPlace && shown === "" ? (placeholder ?? "") : null);
  const words = focused ? null : text;
  function clear() {
    void (onCommit ?? onChange)(null);
    picks.box.current?.focus();
  }
  return (
    <DateBox clearable={!required} worded={words !== null}>
      {text !== null && (
        <span
          data-slot="date-words"
          data-date-words=""
          aria-hidden
          className={cn("pointer-events-none absolute inset-y-0 left-0 flex min-w-0 items-center truncate", read === null && "text-faint", focused && "invisible")}
        >
          {text}
        </span>
      )}
      {field.time ? (
        <DateTimeInput ref={picks.ref} id={id} name={name} value={value} invalid={invalid} describedBy={describedBy} onChange={onChange} {...focus} />
      ) : (
        <Input
          ref={picks.ref}
          id={id}
          name={name}
          type="date"
          {...focus}
          className="w-input-date"
          min={min}
          max={max}
          value={shown}
          data-empty={shown === "" || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(fromText(event.target.value))}
        />
      )}
      {shown !== "" && !required && <IconButton label={copy.records.fields.clear(field.label)} tooltip={copy.common.clear} icon={XIcon} className="absolute" onClick={clear} />}
    </DateBox>
  );
}

export function clockOf(at: string): string {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function placed(day: string, time: string | null): string {
  if (time === null) return dayOnlyAt(day);
  const [hours, minutes] = time.split(":").map(Number) as [number, number];
  return localInstant(day, hours, minutes).toISOString();
}

type DayTimeBoxesProps = Omit<FieldControlProps<"followUp">, "field" | "value" | "onChange" | "onCommit"> & {
  field: Pick<FieldDefinition, "key" | "label">;
  value: DayTime | null;
  picksSave?: boolean;
  onChange: (value: DayTime | null) => void;
  onCommit?: (value: DayTime | null) => Promise<boolean>;
};

export function DayTimeBoxes({ id, name, field, value, invalid, placeholder, describedBy, required, inPlace, picksSave, onChange, onCommit }: DayTimeBoxesProps) {
  const [timeFocused, setTimeFocused] = useState(false);
  const [dayTyped, setDayTyped] = useState(false);
  const [cleared, setCleared] = useState(false);
  const day = value && whenDay(value);
  const time = value?.timed ? clockOf(value.at) : null;
  const timeLabel = copy.fields.dayTime.timeLabel(field.label);
  const onDay = (next: unknown): DayTime | null => (typeof next === "string" ? { at: placed(next, time), timed: time !== null } : null);
  const onTime = (next: string | null): DayTime | null => (value && day ? { at: placed(day, next), timed: next !== null } : null);
  const timeText = time === null ? copy.records.fields.timePlaceholder : inPlace && value ? formatTime(value.at) : null;
  const timeWords = timeFocused ? null : timeText;
  const clearShown = time !== null || cleared;
  const timePicks = usePicks(picksSave ? (text) => void (onCommit ?? onChange)(onTime(text)) : undefined);

  function clearTime() {
    if (time === null) return;
    setCleared(true);
    void (onCommit ?? onChange)(onTime(null));
  }

  return (
    <div data-slot="day-time">
      <DateControl
        id={id}
        name={name}
        field={{ key: field.key, label: field.label, kind: "date" }}
        value={dayTyped ? null : day}
        invalid={invalid}
        placeholder={placeholder}
        describedBy={describedBy}
        required={required}
        inPlace={inPlace}
        picksSave={picksSave}
        onChange={(next) => {
          setDayTyped(next === null && value !== null);
          if (next !== null || value === null) onChange(onDay(next));
        }}
        onCommit={async (next) => {
          setDayTyped(false);
          if (onCommit) return onCommit(onDay(next));
          onChange(onDay(next));
          return true;
        }}
        onLeave={() => setDayTyped(false)}
      />
      {day !== null && (
        <DateBox time clearable={clearShown} worded={timeWords !== null}>
          {timeText !== null && (
            <span
              data-slot="date-words"
              data-date-words=""
              aria-hidden
              className={cn("pointer-events-none absolute inset-y-0 left-0 flex min-w-0 items-center truncate", time === null && "text-faint", timeFocused && "invisible")}
            >
              {timeText}
            </span>
          )}
          <Input
            ref={timePicks.ref}
            name={inputName(name, "time")}
            type="time"
            className="w-input-date"
            value={time ?? ""}
            aria-label={timeLabel}
            aria-describedby={describedBy}
            onFocus={() => setTimeFocused(true)}
            onBlur={() => {
              setTimeFocused(false);
              timePicks.onBlur();
            }}
            onKeyDown={timePicks.onKeyDown}
            onChange={(event) => onChange(onTime(fromText(event.target.value)))}
          />
          {clearShown && (
            <IconButton
              label={copy.records.fields.clear(timeLabel)}
              tooltip={copy.common.clear}
              icon={XIcon}
              className="absolute"
              aria-disabled={time === null || undefined}
              onClick={clearTime}
              onBlur={() => setCleared(false)}
            />
          )}
        </DateBox>
      )}
    </div>
  );
}

export function FollowUpControl({ id, name, field, value, invalid, placeholder, describedBy, inPlace, onChange, onCommit }: FieldControlProps<"followUp">) {
  const followUp = readFollowUp(value);
  const withNote = (next: DayTime | null): FollowUp | null => next && { ...next, note: followUp?.note ?? null };

  return (
    <>
      <DayTimeBoxes
        id={id}
        name={name}
        field={field}
        value={followUp}
        invalid={invalid}
        placeholder={placeholder}
        describedBy={describedBy}
        inPlace={inPlace}
        onChange={(next) => onChange(withNote(next))}
        onCommit={onCommit && ((next) => onCommit(withNote(next)))}
      />
      {followUp && (
        <LineInput
          name={inputName(name, "note")}
          {...nativeInput.text}
          value={followUp.note ?? ""}
          placeholder={copy.records.fields.notePlaceholder}
          aria-label={copy.fields.followUp.noteLabel(field.label)}
          aria-describedby={describedBy}
          onChange={(event) => onChange({ ...followUp, note: fromText(event.target.value) })}
        />
      )}
    </>
  );
}

export function FixedOptionControl({ id, field, value, invalid, describedBy, onChange }: FieldControlProps<"fixedOption">) {
  return <SegmentedControl id={id} label={field.label} options={fixedValuesOf(field)} value={asText(value)} invalid={invalid} describedBy={describedBy} onChange={onChange} />;
}

export function CheckboxControl({ id, value, invalid, describedBy, onChange }: FieldControlProps<"checkbox">) {
  return <Checkbox id={id} checked={value === true} aria-invalid={invalid || undefined} aria-describedby={describedBy} onCheckedChange={(checked) => onChange(checked === true)} />;
}

interface ContactInputProps extends FieldControlProps<"url" | "email" | "phone"> {
  native: (typeof nativeInput)["url" | "email" | "phone"];
  hint: string;
  icon: LucideIcon;
  linkName: (fieldLabel: string, value: string) => string;
  linkTooltip: string;
}

function ContactInput({ id, name, field, value, saved, invalid, placeholder, describedBy, inPlace, onChange, native, hint, icon: Icon, linkName, linkTooltip }: ContactInputProps) {
  const [focused, setFocused] = useState(false);
  const linkOf = (shown: unknown) => {
    const parsed = parseFieldValue(field, shown);
    return parsed.ok && typeof parsed.value === "string" ? { text: parsed.value, href: contactHref(field.kind, parsed.value) } : null;
  };
  const typed = linkOf(value);
  const link = saved === undefined ? typed : linkOf(saved);
  const href = typed?.href ?? null;
  const short = inPlace && !focused && href !== null && field.kind === "url";
  const inputProps = {
    id,
    name,
    ...native,
    placeholder,
    hint,
    value: short ? bareUrl(href) : asText(value),
    title: inPlace && !focused && href !== null ? (short ? href : asText(value)) : undefined,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    "aria-invalid": invalid || undefined,
    "aria-describedby": describedBy,
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) => onChange(fromText(event.target.value)),
  };
  return (
    <div
      data-slot="contact-input"
      className="flex min-w-0 items-center gap-inline max-md:gap-0 max-md:rounded-input max-md:border max-md:border-input max-md:transition-colors max-md:focus-within:border-ring max-md:focus-within:ring-3 max-md:focus-within:ring-ring/50 max-md:has-[[aria-invalid=true]]:border-destructive max-md:has-[[aria-invalid=true]]:ring-3 max-md:has-[[aria-invalid=true]]:ring-destructive/20 max-md:bg-field-fill"
    >
      <LineInput {...inputProps} className={cn("min-w-0 flex-1 max-md:border-0 max-md:bg-transparent max-md:ring-0 max-md:focus-visible:ring-0 max-md:aria-invalid:ring-0", short && linkText)} />
      {link?.href && <IconButton href={link.href} label={linkName(field.label, link.text)} tooltip={linkTooltip} icon={Icon} newTab={field.kind === "url"} data-field-action="" />}
    </div>
  );
}

export function UrlControl(props: FieldControlProps<"url">) {
  return (
    <ContactInput
      {...props}
      native={nativeInput.url}
      hint={copy.records.fields.urlPlaceholder}
      icon={ExternalLinkIcon}
      linkName={(label) => copy.records.fields.openLink(label)}
      linkTooltip={copy.records.fields.openLinkTooltip}
    />
  );
}

export function EmailControl(props: FieldControlProps<"email">) {
  return (
    <ContactInput
      {...props}
      native={nativeInput.email}
      hint={copy.records.fields.emailPlaceholder}
      icon={MailIcon}
      linkName={(_, address) => copy.records.fields.emailLink(address)}
      linkTooltip={copy.records.fields.emailLinkTooltip}
    />
  );
}

export function PhoneControl(props: FieldControlProps<"phone">) {
  return (
    <ContactInput
      {...props}
      native={nativeInput.phone}
      hint={copy.records.fields.phonePlaceholder}
      icon={PhoneIcon}
      linkName={(_, number) => copy.records.fields.callLink(number)}
      linkTooltip={copy.records.fields.callLinkTooltip}
    />
  );
}

export function SingleOptionControl(props: FieldControlProps<"singleOption">) {
  const { id, field, value, placeholder, describedBy, onChange } = props;
  if (field.list === paletteList.slug)
    return <PaletteSelect id={id} label={field.label} value={typeof value === "string" ? value : null} placeholder={placeholder} describedBy={describedBy} onChange={onChange} />;
  return <OptionControl {...props} />;
}

function OptionControl({ id, field, value, placeholder, describedBy, required, onChange }: FieldControlProps<"singleOption">) {
  const definition = useListDefinition(field.list);
  return (
    <OptionPicker
      definition={definition}
      id={id}
      label={field.label}
      placeholder={placeholder}
      describedBy={describedBy}
      required={required}
      value={typeof value === "string" ? value : null}
      onChange={onChange}
    />
  );
}

export function MultiOptionControl({ id, field, value, placeholder, describedBy, onChange }: FieldControlProps<"multiOption">) {
  const definition = useListDefinition(field.list);
  return (
    <OptionPicker definition={definition} id={id} label={field.label} placeholder={placeholder} describedBy={describedBy} multiple value={Array.isArray(value) ? value : []} onChange={onChange} />
  );
}
