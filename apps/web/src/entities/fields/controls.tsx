import {
  copy,
  type DayTime,
  dayOf,
  localInstant,
  type DeclaredFieldKind,
  type EntityValues,
  type FieldOfKind,
  formatWeekdayOf,
  type FollowUp,
  fixedValuesOf,
  isRecord,
  isSalaryPeriod,
  paletteList,
  parseFieldValue,
  readDayTime,
  readFollowUp,
  readWeekdays,
  type RelatedRecord,
  type RichTextDoc,
  type SalaryPeriod,
  salaryPeriods,
} from "@nextrole/shared";
import { ExternalLinkIcon, MailIcon, PhoneIcon, XIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { type ChangeEvent, type ComponentProps, type ReactElement, type Ref, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { DateBox } from "../../components/DateBox";
import { IconButton } from "../../components/IconButton";
import { LineInput } from "../../components/LineInput";
import { SegmentedControl, SegmentedToggles } from "../../components/SegmentedControl";
import { RichTextEditor } from "../../components/rich-text/RichTextEditor";
import { inputName, nativeInput } from "../../components/native-input";
import { useListDefinition } from "../../option-lists/api";
import { OptionPicker } from "../../option-lists/OptionPicker";
import { PaletteSelect } from "../../option-lists/PalettePicker";
import { formatDay, formatInstant, formatTime } from "./day";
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
  values?: EntityValues;
  tint?: string;
  onChange: (value: unknown) => void;
  onCommit?: (value: unknown) => Promise<boolean>;
}

export type FieldControl<K extends DeclaredFieldKind> = (props: FieldControlProps<K>) => ReactElement;

const fromText = (text: string) => (text === "" ? null : text);
const asText = (value: unknown) => (typeof value === "string" ? value : "");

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

export function RichTextControl({ field, value, invalid, describedBy, placeholder, inPlace, recordId, tint, onChange }: FieldControlProps<"richText">) {
  return (
    <RichTextEditor
      label={field.label}
      tint={tint}
      invalid={invalid}
      describedBy={describedBy}
      value={(value as RichTextDoc | null) ?? null}
      placeholder={placeholder}
      recordId={recordId}
      className={inPlace ? undefined : "bg-field-fill"}
      onChange={onChange}
    />
  );
}

interface AmountInputProps extends Omit<ComponentProps<typeof Input>, "value" | "onFocus" | "onBlur"> {
  amount: number | null;
}

function AmountInput({ amount, ...props }: AmountInputProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Input
      {...props}
      type={focused ? "number" : "text"}
      value={amount === null ? "" : focused ? String(amount) : amount.toLocaleString()}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    />
  );
}

const numberOf = (value: unknown) => (typeof value === "number" && !Number.isNaN(value) ? value : null);

export function NumberControl({ id, name, field, value, invalid, placeholder, describedBy, onChange }: FieldControlProps<"number">) {
  const shared = {
    id,
    name,
    className: "w-input-number",
    placeholder,
    "aria-invalid": invalid || undefined,
    "aria-describedby": describedBy,
    onChange: (event: ChangeEvent<HTMLInputElement>) => onChange(event.target.value === "" ? null : Number(event.target.value)),
  };
  if (field.whole) return <AmountInput {...shared} {...nativeInput.wholeNumber} amount={numberOf(value)} />;
  const number = numberOf(value);
  return <Input {...shared} {...nativeInput.number} value={number === null ? "" : String(number)} />;
}

const firstPeriod = salaryPeriods.values[0]?.value as SalaryPeriod;

export function SalaryControl({ id, name, field, value, invalid, placeholder, describedBy, onChange, onCommit }: FieldControlProps<"salary">) {
  const salary = isRecord(value) ? value : {};
  const amount = numberOf(salary.amount);
  const [waiting, setWaiting] = useState<SalaryPeriod>(() => (isSalaryPeriod(salary.period) ? salary.period : firstPeriod));
  const period = isSalaryPeriod(salary.period) ? salary.period : waiting;

  function typeAmount(text: string) {
    setWaiting(period);
    onChange(text === "" ? null : { amount: Number(text), period });
  }

  function pickPeriod(next: SalaryPeriod) {
    setWaiting(next);
    if (amount !== null) void (onCommit ?? onChange)({ amount, period: next });
  }

  return (
    <div data-slot="salary-input" data-empty={amount === null || undefined} className="flex min-w-0 items-center gap-inline">
      <AmountInput
        id={id}
        name={name}
        {...nativeInput.number}
        className="w-auto min-w-0 field-sizing-content"
        amount={amount}
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => typeAmount(event.target.value)}
      />
      <Select value={period} onValueChange={(next) => pickPeriod(next as SalaryPeriod)}>
        <SelectTrigger aria-label={copy.records.fields.salaryPeriod(field.label)} className="shrink-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent position="popper" align="start">
          {salaryPeriods.values.map((entry) => (
            <SelectItem key={entry.value} value={entry.value}>
              {entry.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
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

interface DateTimeInputProps extends Pick<ComponentProps<"input">, "onFocus" | "onBlur"> {
  ref?: Ref<HTMLInputElement>;
  id: string;
  name: string;
  value: unknown;
  max?: string;
  invalid: boolean;
  describedBy?: string;
  onChange: (value: string | null) => void;
}

export function DateTimeInput({ ref, id, name, value, max, invalid, describedBy, onChange, onFocus, onBlur }: DateTimeInputProps) {
  return (
    <Input
      ref={ref}
      onFocus={onFocus}
      onBlur={onBlur}
      id={id}
      name={name}
      type="datetime-local"
      className="w-input-datetime"
      max={max && localDateTime(max)}
      value={localDateTime(value)}
      data-empty={localDateTime(value) === "" || undefined}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => onChange(fromLocalDateTime(event.target.value))}
    />
  );
}

interface DateControlProps extends FieldControlProps<"date"> {
  max?: string;
  onLeave?: () => void;
}

export function DateControl({ id, name, field, value, invalid, describedBy, required, inPlace, max, onChange, onCommit, onLeave }: DateControlProps) {
  const input = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const shown = field.time ? localDateTime(value) : asText(value);
  const focus = {
    onFocus: () => setFocused(true),
    onBlur: () => {
      setFocused(false);
      onLeave?.();
    },
  };
  const text = inPlace && shown !== "" && !invalid ? (field.time ? formatInstant(String(value)) : formatDay(shown)) : null;
  const words = focused ? null : text;
  function clear() {
    void (onCommit ?? onChange)(null);
    input.current?.focus();
  }
  return (
    <DateBox clearable={!required} worded={words !== null}>
      {text !== null && (
        <span data-slot="date-words" data-date-words="" aria-hidden className={cn("pointer-events-none absolute inset-y-0 left-0 flex min-w-0 items-center truncate", focused && "invisible")}>
          {text}
        </span>
      )}
      {field.time ? (
        <DateTimeInput ref={input} id={id} name={name} value={value} invalid={invalid} describedBy={describedBy} onChange={onChange} {...focus} />
      ) : (
        <Input
          ref={input}
          id={id}
          name={name}
          type="date"
          {...focus}
          className="w-input-date"
          max={max}
          value={shown}
          data-empty={shown === "" || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(event) => onChange(fromText(event.target.value))}
        />
      )}
      {shown !== "" && !required && (
        <IconButton label={copy.records.fields.clear(field.label)} tooltip={copy.common.clear} icon={XIcon} className="absolute" onClick={clear} />
      )}
    </DateBox>
  );
}

export function clockOf(at: string): string {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function placed(day: string, time: string | null): string {
  const [hours, minutes] = (time ?? "00:00").split(":").map(Number) as [number, number];
  return localInstant(day, hours, minutes).toISOString();
}

type DayTimeBoxesProps = Omit<FieldControlProps<"dayTime" | "followUp">, "value" | "onChange" | "onCommit"> & {
  value: DayTime | null;
  onChange: (value: DayTime | null) => void;
  onCommit?: (value: DayTime | null) => Promise<boolean>;
};

function DayTimeBoxes({ id, name, field, value, invalid, describedBy, inPlace, onChange, onCommit }: DayTimeBoxesProps) {
  const timeInput = useRef<HTMLInputElement>(null);
  const [timeFocused, setTimeFocused] = useState(false);
  const [dayTyped, setDayTyped] = useState(false);
  const day = value && dayOf(new Date(value.at));
  const time = value?.timed ? clockOf(value.at) : null;
  const timeLabel = copy.fields.dayTime.timeLabel(field.label);
  const onDay = (next: unknown): DayTime | null => (typeof next === "string" ? { at: placed(next, time), timed: time !== null } : null);
  const onTime = (next: string | null): DayTime | null => (value && day ? { at: placed(day, next), timed: next !== null } : null);
  const timeText = time === null ? copy.records.fields.timePlaceholder : inPlace && value ? formatTime(value.at) : null;
  const timeWords = timeFocused ? null : timeText;

  function clearTime() {
    void (onCommit ?? onChange)(onTime(null));
    timeInput.current?.focus();
  }

  return (
    <div data-slot="day-time">
      <DateControl
        id={id}
        name={name}
        field={{ key: field.key, label: field.label, kind: "date" }}
        value={dayTyped ? null : day}
        invalid={invalid}
        describedBy={describedBy}
        inPlace={inPlace}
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
      {value && day && (
        <DateBox time clearable={time !== null} worded={timeWords !== null}>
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
            ref={timeInput}
            name={inputName(name, "time")}
            type="time"
            className="w-input-date"
            value={time ?? ""}
            aria-label={timeLabel}
            aria-describedby={describedBy}
            onFocus={() => setTimeFocused(true)}
            onBlur={() => setTimeFocused(false)}
            onChange={(event) => onChange(onTime(fromText(event.target.value)))}
          />
          {time !== null && (
            <IconButton label={copy.records.fields.clear(timeLabel)} tooltip={copy.common.clear} icon={XIcon} className="absolute" onClick={clearTime} />
          )}
        </DateBox>
      )}
    </div>
  );
}

export function DayTimeControl(props: FieldControlProps<"dayTime">) {
  return <DayTimeBoxes {...props} value={readDayTime(props.value)} />;
}

export function FollowUpControl({ id, name, field, value, invalid, describedBy, inPlace, onChange, onCommit }: FieldControlProps<"followUp">) {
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
  return (
    <SegmentedControl
      id={id}
      label={field.label}
      options={fixedValuesOf(field)}
      value={asText(value)}
      invalid={invalid}
      describedBy={describedBy}
      onChange={onChange}
    />
  );
}

const weekdayOptions = [0, 1, 2, 3, 4, 5, 6].map((day) => ({ value: String(day), label: formatWeekdayOf(day, "long"), short: formatWeekdayOf(day, "narrow") }));

function ownWeekday(value: unknown): number | null {
  const at = readDayTime(value)?.at;
  return at === undefined ? null : new Date(at).getDay();
}

export function WeekdaysControl({ id, field, value, values, invalid, describedBy, onChange }: FieldControlProps<"weekdays">) {
  const picked = readWeekdays(value);
  const own = ownWeekday(values?.[field.dayOf]);
  const shown = picked.length > 0 || own === null ? picked : [own];
  return (
    <SegmentedToggles
      id={id}
      label={field.label}
      options={weekdayOptions}
      value={shown.map(String)}
      invalid={invalid}
      describedBy={describedBy}
      onChange={(next) => {
        if (next.length > 0) onChange(next.map(Number).toSorted((a, b) => a - b));
      }}
    />
  );
}

export function CheckboxControl({ id, value, invalid, describedBy, onChange }: FieldControlProps<"checkbox">) {
  return (
    <Checkbox
      id={id}
      checked={value === true}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onCheckedChange={(checked) => onChange(checked === true)}
    />
  );
}

interface LinkButtonProps {
  href: string;
  label: string;
  icon: LucideIcon;
  tooltip: string;
  newTab: boolean;
  className?: string;
}

function LinkButton({ href, label, tooltip, icon: Icon, newTab, className }: LinkButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button asChild variant="ghost" size="icon-sm" data-field-action="" className={cn("shrink-0 text-muted-foreground", className)} aria-label={label}>
          <a href={href} target={newTab ? "_blank" : undefined} rel="noreferrer">
            <Icon />
          </a>
        </Button>
      </TooltipTrigger>
      <TooltipContent>{tooltip}</TooltipContent>
    </Tooltip>
  );
}

interface ContactInputProps extends FieldControlProps<"url" | "email" | "phone"> {
  native: (typeof nativeInput)["url" | "email" | "phone"];
  icon: LucideIcon;
  linkName: (fieldLabel: string, value: string) => string;
  linkTooltip: string;
}

function ContactInput({ id, name, field, value, saved, invalid, placeholder, describedBy, inPlace, onChange, native, icon: Icon, linkName, linkTooltip }: ContactInputProps) {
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
      <LineInput
        {...inputProps}
        className={cn(
          "min-w-0 flex-1 max-md:border-0 max-md:bg-transparent max-md:ring-0 max-md:focus-visible:ring-0 max-md:aria-invalid:ring-0",
          short && linkText,
        )}
      />
      {link?.href && <LinkButton href={link.href} label={linkName(field.label, link.text)} tooltip={linkTooltip} icon={Icon} newTab={field.kind === "url"} />}
    </div>
  );
}

export function UrlControl(props: FieldControlProps<"url">) {
  return <ContactInput {...props} native={nativeInput.url} icon={ExternalLinkIcon} linkName={(label) => copy.records.fields.openLink(label)} linkTooltip={copy.records.fields.openLinkTooltip} />;
}

export function EmailControl(props: FieldControlProps<"email">) {
  return <ContactInput {...props} native={nativeInput.email} icon={MailIcon} linkName={(_, address) => copy.records.fields.emailLink(address)} linkTooltip={copy.records.fields.emailLinkTooltip} />;
}

export function PhoneControl(props: FieldControlProps<"phone">) {
  return <ContactInput {...props} native={nativeInput.phone} icon={PhoneIcon} linkName={(_, number) => copy.records.fields.callLink(number)} linkTooltip={copy.records.fields.callLinkTooltip} />;
}

export function SingleOptionControl(props: FieldControlProps<"singleOption">) {
  const { id, field, value, describedBy, onChange } = props;
  if (field.list === paletteList.slug)
    return <PaletteSelect id={id} label={field.label} value={typeof value === "string" ? value : null} describedBy={describedBy} onChange={onChange} />;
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
    <OptionPicker
      definition={definition}
      id={id}
      label={field.label}
      placeholder={placeholder}
      describedBy={describedBy}
      multiple
      value={Array.isArray(value) ? value : []}
      onChange={onChange}
    />
  );
}
