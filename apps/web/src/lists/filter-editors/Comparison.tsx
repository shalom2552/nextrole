import { copy } from "@nextrole/shared";
import { type ComponentType, type ReactNode, useId, useState } from "react";
import { Label } from "@/components/ui/label";
import { ErrorText } from "../../components/ErrorText";
import { MenuScroller } from "../../components/picker/PickerMenu";
import { SegmentedControl, segmentedFill } from "../../components/SegmentedControl";
import type { ComparisonDraft } from "./filter-change";

export interface ComparisonInputProps {
  id: string;
  name: string;
  label?: string;
  end?: string;
  value: string;
  touch: boolean;
  invalid: boolean;
  describedBy?: string;
  onChange: (value: string) => void;
  onLeave: () => void;
}

type Box = "first" | "second";

interface ComparisonProps<Op extends string> {
  ops: readonly { value: Op; label: string }[];
  range: Op;
  upper: readonly Op[];
  draft: ComparisonDraft<Op>;
  errors: Partial<Record<Box, string>>;
  name: string;
  hint?: string;
  hintShown?: boolean;
  blank?: (text: string) => boolean;
  lead?: ReactNode;
  touch: boolean;
  onDraft: (draft: ComparisonDraft<Op>) => void;
  Input: ComponentType<ComparisonInputProps>;
}

const isEmpty = (text: string) => text.trim() === "";

export function Comparison<Op extends string>({ ops, range, upper, draft, errors, name, hint, hintShown = true, blank = isEmpty, lead, touch, onDraft, Input }: ComparisonProps<Op>) {
  const id = useId();
  const [left, setLeft] = useState<ReadonlySet<Box>>(new Set());
  const label = "text-field-label text-muted-foreground";
  const { from, to } = copy.lists.filter;

  function choose(op: Op) {
    const { first, second } = draft;
    const kept = (preferred: string, other: string) => (blank(preferred) && !blank(other) ? other : preferred);
    if (op === range && draft.op !== range) onDraft(upper.includes(draft.op) ? { op, first: "", second: first } : { op, first, second: "" });
    else if (op !== range && draft.op === range) onDraft({ op, first: upper.includes(op) ? kept(second, first) : kept(first, second), second: "" });
    else onDraft({ ...draft, op });
  }

  function box(which: Box, boxId: string, boxName: string, boxLabel: string | undefined, end?: string) {
    const error = left.has(which) ? errors[which] : undefined;
    return (
      <>
        <Input
          id={boxId}
          name={boxName}
          label={boxLabel}
          end={end}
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

  function rangeGrid(prefix: string, show: (which: Box, boxId: string, end: string) => ReactNode) {
    return (
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-icon-label gap-y-rows">
        <Label htmlFor={`${prefix}-from`} className={label}>
          {from}
        </Label>
        {show("first", `${prefix}-from`, from)}
        <Label htmlFor={`${prefix}-to`} className={label}>
          {to}
        </Label>
        {show("second", `${prefix}-to`, to)}
      </div>
    );
  }

  const hintLine =
    hint !== undefined &&
    (hintShown ? (
      <p id={`${id}-hint`} className="text-help text-muted-foreground">
        {hint}
      </p>
    ) : (
      touch && (
        <p aria-hidden className="invisible text-help">
          {hint}
        </p>
      )
    ));

  const shown = (
    <>
      {draft.op === range
        ? rangeGrid(id, (which, boxId, end) => box(which, boxId, `${name}-${which === "first" ? "from" : "to"}`, end, end))
        : box(
            "first",
            `${id}-value`,
            `${name}-value`,
            ops.find((op) => op.value === draft.op)?.label,
          )}
      {hintLine}
    </>
  );

  const tallest = (
    <>
      {rangeGrid(`${id}-tallest`, (which, boxId, end) => (
        <Input id={boxId} name={`${name}-tallest-${which}`} label={end} end={end} value={draft[which]} touch={touch} invalid={false} onChange={ignore} onLeave={ignore} />
      ))}
      {hint !== undefined && <p className="text-help">{hint}</p>}
    </>
  );

  return (
    <MenuScroller className="gap-icon-label px-picker-item-x py-picker-item-y">
      {lead}
      <SegmentedControl label={copy.lists.filter.condition} options={ops} value={draft.op} onChange={choose} className={segmentedFill} />
      {touch && draft.op !== range ? (
        <div className="grid *:col-start-1 *:row-start-1">
          <div className="flex min-w-0 flex-col gap-icon-label">{shown}</div>
          <div inert aria-hidden className="invisible flex min-w-0 flex-col gap-icon-label">
            {tallest}
          </div>
        </div>
      ) : (
        shown
      )}
    </MenuScroller>
  );
}

const ignore = () => {};

function without(set: ReadonlySet<Box>, which: Box): ReadonlySet<Box> {
  if (!set.has(which)) return set;
  const next = new Set(set);
  next.delete(which);
  return next;
}
