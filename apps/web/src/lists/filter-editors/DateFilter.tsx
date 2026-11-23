import { type DateFilterOp, dateFilterOps, type FilterDay, type FilterOf, copy } from "@nextrole/shared";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { inputName } from "../../components/native-input";
import { Comparison, type ComparisonInputProps } from "./Comparison";
import { formatDay } from "../../entities/fields/day";
import { applyDraft, type ComparisonDraft, draftErrors, type FilterEditorProps, type FilterUi, notReadMessage, readDraft, readsAsFilter } from "./filter-change";

const words = copy.lists.filter;

const opLabels: Record<DateFilterOp, string> = { on: words.ops.on, before: words.ops.before, after: words.ops.after, between: words.ops.between };

const ops = dateFilterOps.map((value) => ({ value, label: opLabels[value] }));

const upper: readonly DateFilterOp[] = ["before"];

const boxOf = (day: FilterDay | null) => (typeof day === "string" ? day : "");

function draftOf(filter: FilterOf<"date"> | undefined): ComparisonDraft<DateFilterOp> {
  if (!filter) return { op: "on", first: "", second: "" };
  if (filter.op === "between") return { op: "between", first: boxOf(filter.from), second: boxOf(filter.to) };
  return { op: filter.op, first: boxOf(filter.date), second: "" };
}

const partDay = "?";

const readDay = (text: string) => (readsAsFilter({ field: "day", type: "date", op: "after", date: text }) ? text : null);

function filterOf(field: string, draft: ComparisonDraft<DateFilterOp>): FilterOf<"date"> | null {
  const value = readDraft(draft, "between", readDay);
  if (!value) return null;
  if ("one" in value) return draft.op === "between" ? null : { field, type: "date", op: draft.op, date: value.one };
  return { field, type: "date", op: "between", ...value };
}

const boxText = (box: HTMLInputElement) => (box.validity.badInput ? partDay : box.value);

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

function dayWords(day: FilterDay): string {
  if (typeof day === "string") return formatDay(day);
  if (day.days === 0) return words.today;
  if (day.days === -1) return words.yesterday;
  if (day.days === 1) return words.tomorrow;
  return day.days < 0 ? words.daysAgo(-day.days) : words.daysFromNow(day.days);
}

function inOrder(from: FilterDay, to: FilterDay): [FilterDay, FilterDay] {
  if (typeof from === "string" && typeof to === "string") return from <= to ? [from, to] : [to, from];
  if (typeof from !== "string" && typeof to !== "string") return from.days <= to.days ? [from, to] : [to, from];
  return [from, to];
}

function condition(filter: FilterOf<"date">): string {
  switch (filter.op) {
    case "on":
      return dayWords(filter.date);
    case "before":
      return words.before(dayWords(filter.date));
    case "after":
      return words.after(dayWords(filter.date));
  }
  if (filter.from === null) return words.onOrBefore(dayWords(filter.to));
  if (filter.to === null) return words.onOrAfter(dayWords(filter.from));
  const [low, high] = inOrder(filter.from, filter.to);
  const [first, last] = [dayWords(low), dayWords(high)];
  return first === last ? first : words.range(first, last);
}

export const dateFilter: FilterUi<"date"> = { condition, Editor: DateFilter };
