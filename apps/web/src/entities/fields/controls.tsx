import {
  type DeclaredFieldKind,
  type FieldOfKind,
  type LabeledValue,
  optionListDefinition,
  parseFieldValue,
  type RelatedRecord,
  type RichTextDoc,
  webAddress,
} from "@jobtracker/shared";
import { ExternalLinkIcon, MailIcon, PhoneIcon, XIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { type ChangeEvent, type KeyboardEvent, type ReactElement, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { LineInput } from "../../components/LineInput";
import { RowDeleteButton } from "../../components/RowDeleteButton";
import { RichTextEditor } from "../../components/rich-text/RichTextEditor";
import { inputName, nativeInput } from "../../components/native-input";
import { useListDefinition, useOptionList } from "../../option-lists/api";
import { OptionPicker } from "../../option-lists/OptionPicker";
import { bareUrl, contactHref } from "./href";

interface FieldControlProps<K extends DeclaredFieldKind> {
  id: string;
  name: string;
  field: FieldOfKind<K>;
  value: unknown;
  invalid: boolean;
  placeholder?: string;
  describedBy?: string;
  inPlace?: boolean;
  recordId?: string;
  related?: Record<string, RelatedRecord>;
  onChange: (value: unknown) => void;
  onCommit?: (value: unknown) => Promise<boolean>;
}

export type FieldControl<K extends DeclaredFieldKind> = (props: FieldControlProps<K>) => ReactElement;

// Text inputs report an empty box as null, the stored empty value, so clearing a field and typing it back is no edit.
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
      value={asText(value)}
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => onChange(fromText(event.target.value))}
    />
  );
}

export function RichTextControl({ field, value, placeholder, inPlace, recordId, onChange }: FieldControlProps<"richText">) {
  return (
    <RichTextEditor
      label={field.label}
      value={(value as RichTextDoc | null) ?? null}
      placeholder={placeholder}
      recordId={recordId}
      className={inPlace ? undefined : "dark:bg-input/30"}
      onChange={onChange}
    />
  );
}

export function NumberControl({ id, name, value, invalid, placeholder, describedBy, onChange }: FieldControlProps<"number">) {
  return (
    <Input
      id={id}
      name={name}
      {...nativeInput.number}
      className="w-input-number"
      value={typeof value === "number" && !Number.isNaN(value) ? String(value) : ""}
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
    />
  );
}

const pad = (part: number) => String(part).padStart(2, "0");

// datetime-local works in local time without a zone; the value is an ISO instant.
function localDateTime(value: unknown): string {
  if (typeof value !== "string") return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function DateControl({ id, name, field, value, invalid, describedBy, onChange, onCommit }: FieldControlProps<"date">) {
  const input = useRef<HTMLInputElement>(null);
  const shown = field.time ? localDateTime(value) : asText(value);
  // In place a change waits for focus to leave the field, which a clear never does: focus goes back to the input.
  function clear() {
    (onCommit ?? onChange)(null);
    input.current?.focus();
  }
  return (
    <div data-slot="date-input" className="flex min-w-0 items-center gap-inline">
      <Input
        ref={input}
        id={id}
        name={name}
        type={field.time ? "datetime-local" : "date"}
        className={field.time ? "w-input-datetime" : "w-input-date"}
        value={shown}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => {
          const text = event.target.value;
          onChange(text === "" ? null : field.time ? new Date(text).toISOString() : text);
        }}
      />
      {shown !== "" && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-xs" className="shrink-0 text-muted-foreground" aria-label={`Clear ${field.label}`} onClick={clear}>
              <XIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Clear</TooltipContent>
        </Tooltip>
      )}
    </div>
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
  newTab: boolean;
  className?: string;
}

function LinkButton({ href, label, icon: Icon, newTab, className }: LinkButtonProps) {
  return (
    <Button asChild variant="ghost" size="icon-xs" className={cn("shrink-0 text-muted-foreground", className)} aria-label={label}>
      <a href={href} target={newTab ? "_blank" : undefined} rel="noreferrer">
        <Icon />
      </a>
    </Button>
  );
}

interface ContactInputProps extends FieldControlProps<"url" | "email" | "phone"> {
  native: (typeof nativeInput)["url" | "email" | "phone"];
  icon: LucideIcon;
  action: string;
}

function ContactInput({ id, name, field, value, invalid, placeholder, describedBy, inPlace, onChange, native, icon: Icon, action }: ContactInputProps) {
  const [focused, setFocused] = useState(false);
  const parsed = parseFieldValue(field, value);
  const href = parsed.ok && typeof parsed.value === "string" ? contactHref(field.kind, parsed.value) : null;
  const short = inPlace && !focused && href !== null && field.kind === "url";
  const inputProps = {
    id,
    name,
    ...native,
    placeholder,
    value: short ? bareUrl(href) : asText(value),
    title: short ? href : undefined,
    onFocus: () => setFocused(true),
    onBlur: () => setFocused(false),
    "aria-invalid": invalid || undefined,
    "aria-describedby": describedBy,
    onChange: (event: ChangeEvent<HTMLTextAreaElement>) => onChange(fromText(event.target.value)),
  };
  return (
    <div
      data-slot="contact-input"
      className="flex min-w-0 items-center gap-inline max-md:gap-0 max-md:rounded-input max-md:border max-md:border-input max-md:transition-colors max-md:focus-within:border-ring max-md:focus-within:ring-3 max-md:focus-within:ring-ring/50 max-md:has-[[aria-invalid=true]]:border-destructive max-md:has-[[aria-invalid=true]]:ring-3 max-md:has-[[aria-invalid=true]]:ring-destructive/20 max-md:dark:bg-input/30"
    >
      <LineInput
        {...inputProps}
        className="min-w-0 flex-1 max-md:border-0 max-md:bg-transparent max-md:ring-0 max-md:focus-visible:ring-0 max-md:aria-invalid:ring-0 max-md:dark:bg-transparent"
      />
      {href && <LinkButton href={href} label={`${action} ${field.label}`} icon={Icon} newTab={field.kind === "url"} className="max-md:mr-inset" />}
    </div>
  );
}

export function UrlControl(props: FieldControlProps<"url">) {
  return <ContactInput {...props} native={nativeInput.url} icon={ExternalLinkIcon} action="Open" />;
}

export function EmailControl(props: FieldControlProps<"email">) {
  return <ContactInput {...props} native={nativeInput.email} icon={MailIcon} action="Email" />;
}

export function PhoneControl(props: FieldControlProps<"phone">) {
  return <ContactInput {...props} native={nativeInput.phone} icon={PhoneIcon} action="Call" />;
}

export function SingleOptionControl({ id, field, value, placeholder, describedBy, onChange }: FieldControlProps<"singleOption">) {
  const definition = useListDefinition(field.list);
  return (
    <OptionPicker
      definition={definition}
      id={id}
      label={field.label}
      placeholder={placeholder}
      describedBy={describedBy}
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

const valueRow = "flex min-h-option-row min-w-0 items-center gap-option-columns py-option-row-y";

type NewLabeledValue = { option: string | null; value: string };

const noNewRow: NewLabeledValue = { option: null, value: "" };

export function LabeledValuesControl({ id, name, field, value, describedBy, onChange, onCommit }: FieldControlProps<"labeledValues">) {
  const definition = optionListDefinition(field.list);
  const options = useOptionList(definition).data ?? [];
  const [draft, setDraft] = useState<NewLabeledValue>(noNewRow);
  const rows = Array.isArray(value) ? (value as LabeledValue[]) : [];
  const save = onCommit ?? onChange;

  const replace = (index: number, change: Partial<LabeledValue>) => rows.map((row, at) => (at === index ? { ...row, ...change } : row));

  // A row without both a kind and a value is not valid, so the new one stays here until it has them.
  async function addIfComplete(next: NewLabeledValue) {
    if (!next.option || next.value.trim() === "") {
      setDraft(next);
      return;
    }
    setDraft(noNewRow);
    const added = [...rows, { option: next.option, value: next.value }];
    if (!onCommit) return onChange(added);
    if (!(await onCommit(added))) setDraft((current) => (current === noNewRow ? next : current));
  }

  function enter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || !draft.option || draft.value.trim() === "") return;
    event.preventDefault();
    event.currentTarget.blur();
  }

  function clearOnEscape(event: KeyboardEvent<HTMLDivElement>) {
    // Keys from the open kind menu bubble here through its portal; Escape there only closes the menu.
    if (event.key === "Escape" && event.currentTarget.contains(event.target as Node)) setDraft(noNewRow);
  }

  return (
    <fieldset aria-label={field.label} aria-describedby={describedBy} className="min-w-0">
      <ul>
        {rows.map((row, index) => {
          const href = webAddress(row.value.trim());
          const kind = options.find((option) => option.id === row.option)?.name;
          return (
            <li key={row.id ?? index} data-row tabIndex={-1} className={cn(valueRow, "border-b outline-none")}>
              <OptionPicker
                definition={definition}
                label="Method"
                className="w-input-choice shrink-0"
                value={row.option}
                onChange={(option) => option && save(replace(index, { option }))}
              />
              <LineInput
                {...nativeInput.text}
                name={inputName(name, "value")}
                aria-label="Value"
                value={row.value}
                className="min-w-0 flex-1"
                onChange={(event) => onChange(replace(index, { value: event.target.value }))}
              />
              {href && <LinkButton href={href} label={`Open ${row.value}`} icon={ExternalLinkIcon} newTab />}
              <RowDeleteButton label={row.value.trim() || kind || "row"} onClick={() => save(rows.filter((_, at) => at !== index))} />
            </li>
          );
        })}
      </ul>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: it only hears Escape bubbling up from the picker and input inside. */}
      <div className={valueRow} onKeyDown={clearOnEscape}>
        <OptionPicker
          definition={definition}
          label="New kind"
          placeholder="Set kind"
          className="w-input-choice shrink-0"
          value={draft.option}
          onChange={(option) => void addIfComplete({ ...draft, option })}
        />
        <LineInput
          id={id}
          {...nativeInput.text}
          name={inputName(name, "new-value")}
          aria-label="New value"
          placeholder="Add value"
          value={draft.value}
          className="min-w-0 flex-1"
          onChange={(event) => setDraft({ ...draft, value: event.target.value })}
          onKeyDown={enter}
          onBlur={() => void addIfComplete(draft)}
        />
      </div>
    </fieldset>
  );
}
