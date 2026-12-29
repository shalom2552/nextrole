import { createContext, type ReactNode, useContext, useId } from "react";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { InRowsCard } from "./RowsCard";

export const InSettingRow = createContext(false);

export type SettingRowLayout = "inline" | "inline-fixed" | "wrap" | "under-on-phone" | "fill" | "under";

const layouts: Record<SettingRowLayout, { row: string; text: string; control: string }> = {
  inline: { row: "", text: "min-w-setting-label", control: "" },
  "inline-fixed": { row: "", text: "min-w-setting-label", control: "max-w-full shrink-0" },
  wrap: { row: "flex-wrap", text: "basis-setting-label max-md:grow-9999", control: "max-w-full shrink-0 grow" },
  "under-on-phone": {
    row: "flex-wrap md:gap-y-label",
    text: "grow-9999 basis-setting-text max-md:basis-full",
    control: "max-w-full shrink-0 grow max-md:mb-setting-text-y max-md:grid max-md:basis-full",
  },
  fill: {
    row: "max-md:flex-wrap",
    text: "flex-none min-w-setting-label max-md:basis-full",
    control: "flex-1 items-stretch max-md:mb-setting-text-y max-md:basis-full **:data-[slot=option-picker-trigger]:px-input-x",
  },
  under: {
    row: "flex-wrap md:gap-y-label",
    text: "basis-full",
    control: "basis-full items-stretch max-md:mb-setting-text-y **:data-[slot=option-picker-trigger]:px-input-x",
  },
};

const stacked: ReadonlySet<SettingRowLayout> = new Set(["under-on-phone", "fill", "under"]);

const besideOrUnder = { text: "max-md:grow-9999 max-md:basis-setting-text-min", control: "max-md:grow" };

export const fillsRow: ReadonlySet<SettingRowLayout> = new Set(["fill", "under"]);

export const settingRowLook = "min-h-setting-row items-center gap-x-setting-columns py-setting-row-y";

interface SettingRowProps {
  label: string;
  name?: ReactNode;
  htmlFor?: string;
  description?: ReactNode;
  descriptionId?: string;
  layout?: SettingRowLayout;
  grow?: boolean;
  below?: ReactNode;
  className?: string;
  inert?: boolean;
  children?: ReactNode;
}

export function SettingRow({ label, name, htmlFor, description, descriptionId, layout = "inline", grow, below, className, inert, children }: SettingRowProps) {
  const inCard = useContext(InRowsCard);
  const classes = layouts[layout];
  const falls = description && !stacked.has(layout) ? besideOrUnder : undefined;
  const labelId = useId();
  return (
    <Field
      orientation="horizontal"
      aria-labelledby={htmlFor ? undefined : labelId}
      data-setting-row=""
      data-row=""
      inert={inert}
      className={cn(
        settingRowLook,
        "@container/setting-row gap-y-0 border-b last:border-b-0 has-[>[data-slot=field-content]]:items-center",
        classes.row,
        description && "max-md:flex-wrap",
        below && "flex-wrap",
        inCard && "px-card",
        className,
      )}
    >
      <FieldContent
        className={cn(
          "min-w-0 max-md:gap-0 max-md:py-setting-text-y @max-setting-row-narrow/setting-row:[--spacing-setting-label:var(--spacing-setting-label-narrow)]",
          grow && "flex-none",
          classes.text,
          falls?.text,
          below && "grow basis-0",
        )}
      >
        {name ? (
          <div className="flex min-w-0 max-w-full">{name}</div>
        ) : (
          <FieldLabel id={labelId} htmlFor={htmlFor} className="max-w-full text-setting-title">
            <span className="min-w-0 wrap-break-word">{label}</span>
          </FieldLabel>
        )}
        {description && (
          <FieldDescription id={descriptionId} className="text-help text-balance max-md:mt-0 max-md:text-pretty">
            {description}
          </FieldDescription>
        )}
      </FieldContent>
      {children !== undefined && (
        <div
          data-setting-control=""
          data-grow={grow || fillsRow.has(layout) ? "" : undefined}
          data-fill-row={layout === "under-on-phone" ? "" : undefined}
          data-layout={layout}
          className={cn("flex min-w-0 flex-col items-end *:max-w-full", grow ? "flex-1" : classes.control, falls?.control)}
        >
          <InSettingRow value={true}>{children}</InSettingRow>
        </div>
      )}
      {below && <div className="order-last basis-full text-start">{below}</div>}
    </Field>
  );
}
