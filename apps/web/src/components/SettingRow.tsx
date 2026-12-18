import { createContext, type ReactNode, useContext, useId } from "react";
import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";
import { cn } from "@/lib/utils";
import { InRowsCard } from "./RowsCard";

export const InSettingRow = createContext(false);

export type SettingRowLayout = "inline" | "inline-fixed" | "wrap" | "under-on-phone" | "fill" | "under";

const layouts: Record<SettingRowLayout, { row: string; label: string; phoneLabel: string; control: string; hint: string }> = {
  inline: { row: "", label: "min-w-setting-label max-md:contents", phoneLabel: "max-md:grow max-md:min-w-setting-label", control: "", hint: "max-md:order-last" },
  "inline-fixed": { row: "", label: "min-w-setting-label max-md:contents", phoneLabel: "max-md:grow max-md:min-w-setting-label", control: "shrink-0", hint: "max-md:order-last" },
  wrap: {
    row: "flex-wrap",
    label: "basis-setting-label max-md:contents",
    phoneLabel: "max-md:grow max-md:basis-auto max-md:min-w-setting-label",
    control: "max-w-full shrink-0 grow",
    hint: "max-md:order-last max-md:mb-label",
  },
  "under-on-phone": {
    row: "flex-wrap md:gap-y-label",
    label: "basis-setting-text max-md:contents",
    phoneLabel: "max-md:basis-full max-md:mt-label",
    control: "max-w-full shrink-0 max-md:my-label max-md:grid max-md:basis-full",
    hint: "",
  },
  fill: {
    row: "max-md:flex-wrap",
    label: "flex-none min-w-setting-label max-md:contents",
    phoneLabel: "max-md:basis-full max-md:mt-label",
    control: "flex-1 items-stretch max-md:my-label max-md:basis-full **:data-[slot=option-picker-trigger]:px-input-x",
    hint: "",
  },
  under: {
    row: "flex-wrap md:gap-y-label",
    label: "basis-full max-md:contents",
    phoneLabel: "max-md:mt-label",
    control: "basis-full items-stretch max-md:my-label **:data-[slot=option-picker-trigger]:px-input-x",
    hint: "",
  },
};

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
        "@container/setting-row row-rule gap-y-0 has-[>[data-slot=field-content]]:items-center",
        classes.row,
        description && "max-md:flex-wrap",
        below && "flex-wrap",
        inCard && "px-card rule-start-card",
        className,
      )}
    >
      <FieldContent
        className={cn("min-w-0 @max-setting-row-narrow/setting-row:[--spacing-setting-label:var(--spacing-setting-label-narrow)]", grow && "flex-none", classes.label, below && "grow basis-0")}
      >
        {name ? (
          <div className={cn("flex min-w-0 max-w-full", classes.phoneLabel)}>{name}</div>
        ) : (
          <FieldLabel id={labelId} htmlFor={htmlFor} className={cn("max-w-full text-setting-title max-md:min-w-0", grow ? "max-md:flex-none" : classes.phoneLabel, below && "max-md:basis-0")}>
            <span className="min-w-0 wrap-break-word">{label}</span>
          </FieldLabel>
        )}
        {description && (
          <FieldDescription id={descriptionId} className={cn("text-help text-balance max-md:mt-0 max-md:basis-full max-md:text-pretty", classes.hint)}>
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
          className={cn("flex min-w-0 flex-col items-end *:max-w-full", grow ? "flex-1" : classes.control)}
        >
          <InSettingRow value={true}>{children}</InSettingRow>
        </div>
      )}
      {below && <div className="order-last basis-full text-start">{below}</div>}
    </Field>
  );
}
