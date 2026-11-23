import { type FilterOf, type NumberFilterOp, numberFilterOps, copy } from "@nextrole/shared";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { inputName, nativeInput } from "../../components/native-input";
import { Comparison, type ComparisonInputProps } from "./Comparison";
import { applyDraft, type ComparisonDraft, draftErrors, type FilterEditorProps, type FilterUi, notReadMessage, readDraft } from "./filter-change";

const opLabels: Record<NumberFilterOp, string> = { lt: copy.lists.filter.ops.lt, gt: copy.lists.filter.ops.gt, eq: copy.lists.filter.ops.eq, between: copy.lists.filter.ops.between };

const ops = numberFilterOps.map((value) => ({ value, label: opLabels[value] }));

const upper: readonly NumberFilterOp[] = ["lt"];

function draftOf(filter: FilterOf<"number"> | undefined): ComparisonDraft<NumberFilterOp> {
  if (!filter) return { op: "lt", first: "", second: "" };
  if (filter.op === "between") return { op: "between", first: filter.from === null ? "" : String(filter.from), second: filter.to === null ? "" : String(filter.to) };
  return { op: filter.op, first: String(filter.value), second: "" };
}

const decimal = /^[-+]?(\d+\.?\d*|\.\d+)$/;

function readNumber(text: string): number | null {
  const plain = text.trim().replace(",", ".");
  return decimal.test(plain) ? Number(plain) : null;
}

function filterOf(field: string, draft: ComparisonDraft<NumberFilterOp>): FilterOf<"number"> | null {
  const value = readDraft(draft, "between", readNumber);
  if (!value) return null;
  if ("one" in value) return draft.op === "between" ? null : { field, type: "number", op: draft.op, value: value.one };
  return { field, type: "number", op: "between", ...value };
}

function NumberInput({ id, name, label, value, touch, invalid, describedBy, onChange, onLeave }: ComparisonInputProps) {
  return (
    <Input
      id={id}
      name={name}
      {...nativeInput.decimal}
      aria-label={label}
      placeholder={copy.lists.filter.number}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      value={value}
      className="w-full"
      onChange={(event) => onChange(event.target.value)}
      onBlur={onLeave}
      onKeyDown={(event) => {
        const step = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
        if (step !== 0) {
          event.preventDefault();
          onChange(String((readNumber(value) ?? 0) + step));
        }
        if (event.key !== "Enter") return;
        onLeave();
        if (touch) event.currentTarget.blur();
      }}
    />
  );
}

function NumberFilter({ field, filter, touch, onChange }: FilterEditorProps<"number">) {
  const [draft, setDraft] = useState(() => draftOf(filter));
  function edit(next: ComparisonDraft<NumberFilterOp>) {
    setDraft(next);
    applyDraft(field.key, filterOf(field.key, next), filter !== undefined, onChange);
  }
  return (
    <Comparison
      ops={ops}
      range="between"
      upper={upper}
      draft={draft}
      errors={draftErrors(draft, "between", readNumber, () => notReadMessage(field, "number"))}
      name={inputName("filters", field.key)}
      hint={field.filterHint}
      touch={touch}
      onDraft={edit}
      Input={NumberInput}
    />
  );
}

const numberText = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 20 });

function condition(filter: FilterOf<"number">): string {
  if (filter.op !== "between") return filter.op === "eq" ? numberText(filter.value) : (filter.op === "lt" ? copy.lists.filter.under : copy.lists.filter.over)(numberText(filter.value));
  if (filter.from === null) return copy.lists.filter.atMost(numberText(filter.to));
  if (filter.to === null) return copy.lists.filter.atLeast(numberText(filter.from));
  const [low, high] = filter.from <= filter.to ? [filter.from, filter.to] : [filter.to, filter.from];
  return copy.lists.filter.range(numberText(low), numberText(high));
}

export const numberFilter: FilterUi<"number"> = { condition, Editor: NumberFilter };
