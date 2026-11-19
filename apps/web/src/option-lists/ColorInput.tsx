import type { Ref } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { InlineField } from "../components/InlineField";
import { ColorDot } from "./OptionBadge";

// The own value of a color in Colors, picked natively: a ghost button's look, holding the color as a dot. The input lies
// invisible over the whole hit area, so a click anywhere on it opens the picker there. It saves when the picker closes.
export function ColorInput({
  value,
  label,
  disabled,
  onSave,
  ref,
}: {
  value: string;
  label: string;
  disabled: boolean;
  onSave: (color: string) => Promise<string | null>;
  ref: Ref<HTMLInputElement>;
}) {
  return (
    <InlineField value={value} onSave={onSave}>
      {(field) => (
        <span
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon-sm" }),
            "relative size-option-handle has-disabled:pointer-events-none has-disabled:opacity-disabled has-focus-visible:border-ring has-focus-visible:ring-3 has-focus-visible:ring-ring/50",
          )}
        >
          <ColorDot hex={field.value} className="size-dot" />
          <input
            ref={(input) => {
              if (typeof ref === "function") ref(input);
              else if (ref) ref.current = input;
              if (!input) return;
              // React's onChange follows every move inside the picker; the native change event is the choice.
              const choose = () => field.commit(input.value);
              input.addEventListener("change", choose);
              return () => input.removeEventListener("change", choose);
            }}
            type="color"
            aria-label={label}
            value={field.value}
            disabled={disabled}
            className="absolute inset-0 size-full cursor-pointer opacity-0 disabled:cursor-default"
            onChange={(event) => field.onChange(event.target.value)}
          />
        </span>
      )}
    </InlineField>
  );
}
