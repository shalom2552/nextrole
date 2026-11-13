import { type DeclaredFieldKind, type FieldOfKind, optionListDefinition, parseFieldValue, type RichTextDoc } from "@jobtracker/shared";
import { ExternalLinkIcon, MailIcon, PhoneIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { type ChangeEvent, type ReactElement, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Textarea } from "@/components/ui/textarea";
import { RichTextEditor } from "../../components/rich-text/RichTextEditor";
import { nativeInput } from "../../components/native-input";
import { useBelow } from "../../hooks/use-below";
import { OptionPicker } from "../../option-lists/OptionPicker";
import { bareUrl, contactHref } from "./href";

export interface FieldControlProps<K extends DeclaredFieldKind> {
  id: string;
  name: string;
  field: FieldOfKind<K>;
  value: unknown;
  invalid: boolean;
  // Hint shown in an empty box: the kind part's, or the place's own (a record's page).
  placeholder?: string;
  // The id of the message explaining an invalid value, while there is one.
  describedBy?: string;
  // Edited in place (`InlineField`), where it reads as plain text: a link shows without its scheme until focused.
  inPlace?: boolean;
  onChange: (value: unknown) => void;
}

export type FieldControl<K extends DeclaredFieldKind> = (props: FieldControlProps<K>) => ReactElement;

// Text inputs report an empty box as null, the stored empty value, so clearing a field and typing it back is no edit.
const fromText = (text: string) => (text === "" ? null : text);
const asText = (value: unknown) => (typeof value === "string" ? value : "");

export function TextControl({ id, name, value, invalid, placeholder, describedBy, onChange }: FieldControlProps<"text">) {
  return (
    <Input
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

export function RichTextControl({ field, value, placeholder, onChange }: FieldControlProps<"richText">) {
  return <RichTextEditor label={field.label} value={(value as RichTextDoc | null) ?? null} placeholder={placeholder} onChange={onChange} />;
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

export function DateControl({ id, name, field, value, invalid, describedBy, onChange }: FieldControlProps<"date">) {
  if (field.time) {
    return (
      <Input
        id={id}
        name={name}
        type="datetime-local"
        className="w-input-datetime"
        value={localDateTime(value)}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onChange(event.target.value === "" ? null : new Date(event.target.value).toISOString())}
      />
    );
  }
  return (
    <Input
      id={id}
      name={name}
      type="date"
      className="w-input-date"
      value={asText(value)}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => onChange(fromText(event.target.value))}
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

interface ContactInputProps extends FieldControlProps<"url" | "email" | "phone"> {
  native: (typeof nativeInput)["url" | "email" | "phone"];
  icon: LucideIcon;
  action: string;
}

// A text input with a button that opens the address (site, mail, call) once it is valid: after the box, as in the
// design, but inside it on phones, where the user prefers it.
function ContactInput({ id, name, field, value, invalid, placeholder, describedBy, inPlace, onChange, native, icon: Icon, action }: ContactInputProps) {
  const [focused, setFocused] = useState(false);
  const phone = useBelow("md");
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
    onChange: (event: ChangeEvent<HTMLInputElement>) => onChange(fromText(event.target.value)),
  };
  const link = href && (
    <a href={href} target={field.kind === "url" ? "_blank" : undefined} rel="noreferrer">
      <Icon />
    </a>
  );
  if (phone) {
    return (
      <InputGroup>
        <InputGroupInput {...inputProps} />
        {link && (
          <InputGroupAddon align="inline-end">
            <InputGroupButton asChild size="icon-xs" aria-label={`${action} ${field.label}`}>
              {link}
            </InputGroupButton>
          </InputGroupAddon>
        )}
      </InputGroup>
    );
  }
  return (
    <div data-slot="contact-input" className="flex min-w-0 items-center gap-inline">
      <Input {...inputProps} className="min-w-0 flex-1" />
      {link && (
        <Button asChild variant="ghost" size="icon-xs" className="shrink-0 text-muted-foreground" aria-label={`${action} ${field.label}`}>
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

export function SingleOptionControl({ field, value, placeholder, onChange }: FieldControlProps<"singleOption">) {
  return (
    <OptionPicker
      definition={optionListDefinition(field.list)}
      label={field.label}
      placeholder={placeholder}
      value={typeof value === "string" ? value : null}
      onChange={onChange}
    />
  );
}

export function MultiOptionControl({ field, value, placeholder, onChange }: FieldControlProps<"multiOption">) {
  return (
    <OptionPicker
      definition={optionListDefinition(field.list)}
      label={field.label}
      placeholder={placeholder}
      multiple
      value={Array.isArray(value) ? value : []}
      onChange={onChange}
    />
  );
}
