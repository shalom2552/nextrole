import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ErrorText } from "./ErrorText";
import { LineInput } from "./LineInput";
import { nativeInput } from "./native-input";
import type { useAddLine } from "./use-add-line";

interface AddLineRowProps {
  line: ReturnType<typeof useAddLine>;
  label: string;
  name: string;
  slot: string;
  inCard?: boolean;
  ruled?: boolean;
  input?: Partial<ComponentProps<typeof LineInput>>;
  children?: ReactNode;
}

export function AddLineRow({ line: { error, errorId, input }, label, name, slot, inCard = false, ruled = true, input: more, children }: AddLineRowProps) {
  return (
    <div data-slot={slot} className={cn(ruled && "border-b last:border-b-0", inCard ? "px-card py-linked-row-y" : "px-edge py-stacked-y")}>
      <div className={cn("grid grid-cols-[auto_minmax(0,1fr)] items-center", inCard ? "gap-x-linked-row" : "gap-x-lead-title")}>
        <span aria-hidden className={cn("flex shrink-0 items-center justify-center text-muted-foreground [&_svg]:size-icon", inCard ? "w-avatar" : "w-row-lead")}>
          <PlusIcon />
        </span>
        <div data-slot="inline-field" className="min-w-0">
          <LineInput {...nativeInput.text} {...input} {...more} name={name} aria-label={label} placeholder={label} className="-ms-input-text" />
        </div>
        {error && (
          <ErrorText id={errorId} className="col-start-2">
            {error}
          </ErrorText>
        )}
        {children}
      </div>
    </div>
  );
}
