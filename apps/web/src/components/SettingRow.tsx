import { createContext, type ReactNode, useContext } from "react";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { InRowsCard } from "./RowsCard";

// True inside a setting row: a value edited in place there keeps its box at rest (`InlineField`), so every row of a
// card reads as a control to set, on touch too, where nothing shows a plain value can be pressed.
export const InSettingRow = createContext(false);

// "wrap": the control goes under its label only when the two do not fit side by side, and ends on the row's end either
// way; on a phone the label asks for its whole text, so the control moves down before a label word does ("Reduce Motion"
// at 360). "under-on-phone": under its label on a phone, for a right side that is read rather than set (the values on Built-In),
// which beside a narrow label squeezed both.
export type SettingRowLayout = "inline" | "wrap" | "under-on-phone";

// `label` sizes the label column from `md`; below it that column steps aside (`contents`), so `phoneLabel` sizes the
// label itself, and the hint takes its own line across the row. Inline, the label keeps its least width and the control
// gives way, its text cut, so a long value (a list's name) never breaks the label a letter a line.
const layouts: Record<SettingRowLayout, { row: string; label: string; phoneLabel: string; control: string; hint: string }> = {
  inline: { row: "", label: "min-w-setting-label", phoneLabel: "max-md:min-w-setting-label max-md:flex-1", control: "", hint: "max-md:order-last max-md:mb-label" },
  wrap: { row: "flex-wrap", label: "basis-setting-label", phoneLabel: "max-md:grow max-md:basis-auto max-md:min-w-setting-label", control: "max-w-full shrink-0 grow", hint: "max-md:order-last max-md:mb-label" },
  "under-on-phone": {
    row: "flex-wrap",
    label: "basis-setting-label",
    phoneLabel: "max-md:basis-full max-md:mt-label",
    control: "max-w-full shrink-0 max-md:my-label max-md:items-start",
    hint: "",
  },
};

interface SettingRowProps {
  label: string;
  htmlFor?: string;
  description?: string;
  descriptionId?: string;
  layout?: SettingRowLayout;
  // The control takes the room left after the label, for text.
  grow?: boolean;
  // Across the row under the label and control, so a message never squeezes or moves either.
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}

// One height with or without a box in it, growing only for a hint. In a card of rows (`RowsCard`) the row is set in to
// the card's text edge, where its box ends too.
export function SettingRow({ label, htmlFor, description, descriptionId, layout = "inline", grow, error, className, children }: SettingRowProps) {
  const inCard = useContext(InRowsCard);
  const classes = layouts[layout];
  return (
    <Field
      orientation="horizontal"
      data-setting-row=""
      className={cn(
        "min-h-setting-row items-center gap-x-setting-columns gap-y-0 border-b py-setting-row-y last:border-b-0 has-[>[data-slot=field-content]]:items-center",
        classes.row,
        description && "max-md:flex-wrap",
        error && "flex-wrap",
        inCard && "px-card",
        className,
      )}
    >
      <FieldContent className={cn("min-w-0 max-md:contents", grow && "flex-none", classes.label)}>
        <FieldLabel htmlFor={htmlFor} className={cn("max-w-full text-setting-title max-md:min-w-0", grow ? "max-md:flex-none" : classes.phoneLabel)}>
          <span className="min-w-0 wrap-break-word">{label}</span>
        </FieldLabel>
        {description && (
          <FieldDescription id={descriptionId} className={cn("text-help text-balance max-md:mt-0 max-md:basis-full", classes.hint)}>
            {description}
          </FieldDescription>
        )}
      </FieldContent>
      <div
        data-setting-control=""
        data-grow={grow ? "" : undefined}
        className={cn("flex min-w-0 flex-col items-end *:max-w-full", grow ? "flex-1" : classes.control)}
      >
        <InSettingRow value={true}>{children}</InSettingRow>
      </div>
      {error && <div className="basis-full text-left">{error}</div>}
    </Field>
  );
}
