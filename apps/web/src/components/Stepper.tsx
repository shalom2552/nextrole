import { MinusIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { IconButton } from "./IconButton";
import { LineInput } from "./LineInput";
import { nativeInput } from "./native-input";

interface StepperProps {
  id: string;
  name: string;
  value: number;
  max: number;
  fewer: string;
  more: string;
  describedBy?: string;
  onChange: (value: number) => void;
}

const wholeNumber = /^\d+$/;

const parseWhole = (text: string) => (wholeNumber.test(text.trim()) ? Number(text) : Number.NaN);

const steps: Readonly<Record<string, number>> = { ArrowUp: 1, ArrowDown: -1 };

export function Stepper({ id, name, value, max, fewer, more, describedBy, onChange }: StepperProps) {
  const [text, setText] = useState<string | null>(null);
  const fits = (count: number) => Number.isInteger(count) && count >= 1 && count <= max;
  const step = (by: number) => {
    setText(null);
    const next = Math.min(max, Math.max(1, value + by));
    if (next !== value) onChange(next);
  };
  return (
    <div data-slot="stepper" className="flex h-control shrink-0 rounded-control border bg-background">
      <IconButton label={fewer} icon={MinusIcon} size="icon" className="h-full rounded-none rounded-s-control @max-xs:w-icon-pitch" disabled={value <= 1} onClick={() => step(-1)} />
      <LineInput
        id={id}
        name={name}
        {...nativeInput.integer}
        value={text ?? String(value)}
        aria-invalid={(text !== null && !fits(parseWhole(text))) || undefined}
        aria-describedby={describedBy}
        className="h-full w-input-digits-min shrink-0 rounded-none border-y-0 border-x-border px-0 text-center"
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => {
          setText(event.target.value);
          const next = parseWhole(event.target.value);
          if (fits(next) && next !== value) onChange(next);
        }}
        onBlur={() => setText(null)}
        onKeyDown={(event) => {
          const by = steps[event.key];
          if (by === undefined) return;
          event.preventDefault();
          step(by);
        }}
      />
      <IconButton label={more} icon={PlusIcon} size="icon" className="h-full rounded-none rounded-e-control @max-xs:w-icon-pitch" disabled={value >= max} onClick={() => step(1)} />
    </div>
  );
}
