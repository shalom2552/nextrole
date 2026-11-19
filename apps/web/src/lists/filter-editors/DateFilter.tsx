import { type DateFilterOp, dateFilterOps, type FilterOf, copy } from "@nextrole/shared";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { inputName } from "../../components/native-input";
import { Comparison, type ComparisonInputProps } from "./Comparison";
import { formatDay } from "../../entities/fields/day";
import { applyDraft, type ComparisonDraft, draftErrors, type FilterEditorProps, type FilterUi, notReadMessage, readDraft, readsAsFilter } from "./filter-change";

const opLabels: Record<DateFilterOp, string> = { before: copy.lists.filter.ops.before, after: copy.lists.filter.ops.after, between: copy.lists.filter.ops.between };

const ops = dateFilterOps.map((value) => ({ value, label: opLabels[value] }));

const upper: readonly DateFilterOp[] = ["before"];

function draftOf(filter: FilterOf<"date"> | undefined): ComparisonDraft<DateFilterOp> {
  if (!filter) return { op: "before", first: "", second: "" };
  if (filter.op === "between") return { op: "between", first: filter.from ?? "", second: filter.to ?? "" };
  return { op: filter.op, first: filter.date, second: "" };
}

// A date box holding part of a day has the empty value; this stands for it, so the box reads as not a day.
const partDay = "?";

const readDay = (text: string) => (readsAsFilter({ field: "day", type: "date", op: "after", date: text }) ? text : null);

function filterOf(field: string, draft: ComparisonDraft<DateFilterOp>): FilterOf<"date"> | null {
  const value = readDraft(draft, "between", readDay);
  if (!value) return null;
  if ("one" in value) return draft.op === "between" ? null : { field, type: "date", op: draft.op, date: value.one };
  return { field, type: "date", op: "between", ...value };
}

const boxText = (box: HTMLInputElement) => (box.validity.badInput ? partDay : box.value);

// A filter is by day, so a field that also holds a time still gets a date box, as a date field's own control does.
function DateInput({ id, name, label, value, invalid, describedBy, onChange, onLeave }: ComparisonInputProps) {
  return (
    <Input
      id={id}
      name={name}
      type="date"
      aria-label={label}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      value={value === partDay ? "" : value}
      data-empty={value === "" || undefined}
      className="w-full"
      onChange={(event) => onChange(boxText(event.target))}
      // A day typed part way from empty fires no change, so it is read again on the way out.
      onBlur={(event) => {
        const text = boxText(event.currentTarget);
        if (text !== value) onChange(text);
        onLeave();
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") onLeave();
      }}
    />
  );
}

function DateFilter({ field, filter, touch, onChange }: FilterEditorProps<"date">) {
  const [draft, setDraft] = useState(() => draftOf(filter));
  function edit(next: ComparisonDraft<DateFilterOp>) {
    setDraft(next);
    applyDraft(field.key, filterOf(field.key, next), filter !== undefined, onChange);
  }
  return (
    <Comparison
      ops={ops}
      range="between"
      upper={upper}
      draft={draft}
      errors={draftErrors(draft, "between", readDay, notReadMessage(field, "date"))}
      name={inputName("filters", field.key)}
      touch={touch}
      onDraft={edit}
      Input={DateInput}
    />
  );
}

function condition(filter: FilterOf<"date">): string {
  if (filter.op !== "between") return filter.op === "before" ? copy.lists.filter.before(formatDay(filter.date)) : copy.lists.filter.after(formatDay(filter.date));
  if (filter.from === null) return copy.lists.filter.onOrBefore(formatDay(filter.to));
  if (filter.to === null) return copy.lists.filter.onOrAfter(formatDay(filter.from));
  const [low, high] = filter.from <= filter.to ? [filter.from, filter.to] : [filter.to, filter.from];
  return copy.lists.filter.range(formatDay(low), formatDay(high));
}

export const dateFilter: FilterUi<"date"> = { condition, Editor: DateFilter };
