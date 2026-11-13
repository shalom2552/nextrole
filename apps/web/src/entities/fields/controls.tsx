import { type DeclaredFieldKind, type FieldOfKind, optionListDefinition, parseFieldValue, type RichTextDoc } from "@jobtracker/shared";
import { ExternalLinkIcon, MailIcon, PhoneIcon, XIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { type ChangeEvent, type ReactElement, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { LineInput } from "../../components/LineInput";
import { RichTextEditor } from "../../components/rich-text/RichTextEditor";
import { nativeInput } from "../../components/native-input";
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
  onChange: (value: unknown) => void;
  onCommit?: (value: unknown) => void;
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

export function RichTextControl({ field, value, placeholder, inPlace, onChange }: FieldControlProps<"richText">) {
  return <RichTextEditor label={field.label} value={(value as RichTextDoc | null) ?? null} placeholder={placeholder} className={inPlace ? undefined : "dark:bg-input/30"} onChange={onChange} />;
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
  const link = href && (
    <a href={href} target={field.kind === "url" ? "_blank" : undefined} rel="noreferrer">
      <Icon />
    </a>
  );
  return (
    <div
      data-slot="contact-input"
      className="flex min-w-0 items-center gap-inline max-md:gap-0 max-md:rounded-input max-md:border max-md:border-input max-md:transition-colors max-md:focus-within:border-ring max-md:focus-within:ring-3 max-md:focus-within:ring-ring/50 max-md:has-[[aria-invalid=true]]:border-destructive max-md:has-[[aria-invalid=true]]:ring-3 max-md:has-[[aria-invalid=true]]:ring-destructive/20 max-md:dark:bg-input/30"
    >
      <LineInput
        {...inputProps}
        className="min-w-0 flex-1 max-md:border-0 max-md:bg-transparent max-md:ring-0 max-md:focus-visible:ring-0 max-md:aria-invalid:ring-0 max-md:dark:bg-transparent"
      />
      {link && (
        <Button asChild variant="ghost" size="icon-xs" className="shrink-0 text-muted-foreground max-md:mr-inset" aria-label={`${action} ${field.label}`}>
          {link}
        </Button>
      )}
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
  return (
    <OptionPicker
      definition={optionListDefinition(field.list)}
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
  return (
    <OptionPicker
      definition={optionListDefinition(field.list)}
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
