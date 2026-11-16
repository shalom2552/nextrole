import type { ReactNode } from "react";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";

// "stack": a control too wide to share a narrow row with its label goes under it once the rail sits above the panel.
// "wrap": the control goes under its label only when the two do not fit side by side.
export type SettingRowLayout = "inline" | "stack" | "wrap";

interface SettingRowProps {
  label: string;
  htmlFor?: string;
  description?: string;
  descriptionId?: string;
  layout?: SettingRowLayout;
  // The control takes the room left after the label, for text.
  grow?: boolean;
  className?: string;
  children: ReactNode;
}

export function SettingRow({ label, htmlFor, description, descriptionId, layout = "inline", grow, className, children }: SettingRowProps) {
  const stack = layout === "stack";
  const wrap = layout === "wrap";
  return (
    <Field
      orientation="horizontal"
      className={cn(
        "min-h-setting-row items-center gap-setting-columns border-b py-option-row-y last:border-b-0 has-[>[data-slot=field-content]]:items-center",
        stack && "@max-rail-beside/main:flex-col @max-rail-beside/main:items-stretch @max-rail-beside/main:has-[>[data-slot=field-content]]:items-stretch",
        wrap && "flex-wrap",
        className,
      )}
    >
      <FieldContent className={cn("min-w-0", grow && "flex-none", wrap && "basis-setting-label")}>
        <FieldLabel htmlFor={htmlFor} className="max-w-full text-setting-title">
          <span className="min-w-0 wrap-break-word">{label}</span>
        </FieldLabel>
        {description && (
          <FieldDescription id={descriptionId} className="text-help">
            {description}
          </FieldDescription>
        )}
      </FieldContent>
      <div
        className={cn(
          "flex min-w-0 flex-col items-end text-right",
          grow ? "flex-1" : "shrink-0",
          wrap && "max-w-full *:max-w-full",
          stack && "@max-rail-beside/main:items-stretch @max-rail-beside/main:text-left",
        )}
      >
        {children}
      </div>
    </Field>
  );
}
