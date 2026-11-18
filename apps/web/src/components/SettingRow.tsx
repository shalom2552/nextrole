import { type ReactNode, useContext } from "react";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { InRowsCard } from "./RowsCard";

// "wrap": the control goes under its label only when the two do not fit side by side. "under-on-phone": under its label
// on a phone, for a right side that is read rather than set (Built-in's values), which beside a narrow label squeezed both.
export type SettingRowLayout = "inline" | "wrap" | "under-on-phone";

const layouts: Record<SettingRowLayout, { row: string; label: string; control: string }> = {
  inline: { row: "", label: "", control: "" },
  wrap: { row: "flex-wrap", label: "basis-setting-label", control: "max-w-full *:max-w-full" },
  "under-on-phone": {
    row: "flex-wrap",
    label: "basis-setting-label max-md:basis-full",
    control: "max-w-full *:max-w-full max-md:items-start max-md:text-left",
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

// In a card of rows (`RowsCard`) the row is set in from the card's edge, and on a phone its boxes are a finger tall, as
// its switches and segmented controls are.
export function SettingRow({ label, htmlFor, description, descriptionId, layout = "inline", grow, error, className, children }: SettingRowProps) {
  const inCard = useContext(InRowsCard);
  const classes = layouts[layout];
  return (
    <Field
      orientation="horizontal"
      data-setting-row=""
      className={cn(
        "min-h-setting-row items-center gap-setting-columns border-b py-option-row-y last:border-b-0 has-[>[data-slot=field-content]]:items-center",
        classes.row,
        error && "flex-wrap gap-y-0",
        inCard && "px-card py-setting-row-y max-md:[--spacing-input:var(--spacing-button-hit)] max-md:[--spacing-picker:var(--spacing-button-hit)]",
        className,
      )}
    >
      <FieldContent className={cn("min-w-0", grow && "flex-none", classes.label)}>
        <FieldLabel htmlFor={htmlFor} className="max-w-full text-setting-title">
          <span className="min-w-0 wrap-break-word">{label}</span>
        </FieldLabel>
        {description && (
          <FieldDescription id={descriptionId} className="text-help">
            {description}
          </FieldDescription>
        )}
      </FieldContent>
      <div data-setting-control="" data-grow={grow ? "" : undefined} className={cn("flex min-w-0 flex-col items-end text-right", grow ? "flex-1" : "shrink-0", classes.control)}>
        {children}
      </div>
      {error && <div className="basis-full text-left">{error}</div>}
    </Field>
  );
}
