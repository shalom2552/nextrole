import { copy } from "@nextrole/shared";
import { type ComponentType, useId, useState } from "react";
import { Label } from "@/components/ui/label";
import { ErrorText } from "../../components/ErrorText";
import { SegmentedControl } from "../../components/SegmentedControl";
import type { ComparisonDraft } from "./filter-change";

export interface ComparisonInputProps {
  id: string;
  name: string;
  label?: string;
  value: string;
  touch: boolean;
  invalid: boolean;
  describedBy?: string;
  onChange: (value: string) => void;
  // Blur or Enter: the box is done with, so what it holds that does not read shows as an error.
  onLeave: () => void;
}

type Box = "first" | "second";

interface ComparisonProps<Op extends string> {
  ops: readonly { value: Op; label: string }[];
  range: Op;
  // Conditions whose one value is a top end (under, before): switching to a range carries it to To, and back.
  upper: readonly Op[];
  draft: ComparisonDraft<Op>;
  // Per box, what is wrong with its text when it does not read; absent when it reads or is empty.
  errors: Partial<Record<Box, string>>;
  name: string;
  // Under the boxes, and read with each.
  hint?: string;
  touch: boolean;
  onDraft: (draft: ComparisonDraft<Op>) => void;
  // A component defined once, not per render, or the box would remount and drop focus on every key.
  Input: ComponentType<ComparisonInputProps>;
}

// A condition, then one box or a range's two under it, each on its own line so a date box fits at any width.
export function Comparison<Op extends string>({ ops, range, upper, draft, errors, name, hint, touch, onDraft, Input }: ComparisonProps<Op>) {
  const id = useId();
  // An error waits until its box is left, so a value half typed ("-") is not called wrong while it is typed.
  const [left, setLeft] = useState<ReadonlySet<Box>>(new Set());
  const label = "text-field-label text-muted-foreground";

  function choose(op: Op) {
    const { first, second } = draft;
    if (op === range && draft.op !== range) onDraft(upper.includes(draft.op) ? { op, first: "", second: first } : { op, first, second: "" });
    else if (op !== range && draft.op === range) onDraft({ op, first: upper.includes(op) ? second || first : first || second, second: "" });
    else onDraft({ ...draft, op });
  }

  function box(which: Box, boxId: string, boxName: string, boxLabel?: string) {
    const error = left.has(which) ? errors[which] : undefined;
    return (
      <>
        <Input
          id={boxId}
          name={boxName}
          label={boxLabel}
          value={draft[which]}
          touch={touch}
          invalid={error !== undefined}
          describedBy={[error === undefined ? undefined : `${boxId}-error`, hint === undefined ? undefined : `${id}-hint`].filter(Boolean).join(" ") || undefined}
          onChange={(text) => {
            setLeft((current) => without(current, which));
            onDraft({ ...draft, [which]: text });
          }}
          onLeave={() => setLeft((current) => new Set(current).add(which))}
        />
        {error !== undefined && (
          <ErrorText id={`${boxId}-error`} className="col-start-2">
            {error}
          </ErrorText>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-icon-label px-picker-item-x py-picker-item-y">
      <SegmentedControl label={copy.lists.filter.condition} options={ops} value={draft.op} onChange={choose} className="flex w-full shrink-0 *:flex-auto" />
      {draft.op === range ? (
        <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-icon-label gap-y-rows">
          <Label htmlFor={`${id}-from`} className={label}>
            {copy.lists.filter.from}
          </Label>
          {box("first", `${id}-from`, `${name}-from`)}
          <Label htmlFor={`${id}-to`} className={label}>
            {copy.lists.filter.to}
          </Label>
          {box("second", `${id}-to`, `${name}-to`)}
        </div>
      ) : (
        box(
          "first",
          `${id}-value`,
          `${name}-value`,
          ops.find((op) => op.value === draft.op)?.label,
        )
      )}
      {hint !== undefined && (
        <p id={`${id}-hint`} className="text-help text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}

function without(set: ReadonlySet<Box>, which: Box): ReadonlySet<Box> {
  if (!set.has(which)) return set;
  const next = new Set(set);
  next.delete(which);
  return next;
}
