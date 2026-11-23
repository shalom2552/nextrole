import { type DateFilterOp, dateFilterOps, type FilterDay, type FilterOf, copy, relativeDaysMax } from "@nextrole/shared";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { LineInput } from "../../components/LineInput";
import { inputName, nativeInput } from "../../components/native-input";
import { SegmentedControl } from "../../components/SegmentedControl";
import { Comparison, type ComparisonInputProps } from "./Comparison";
import { formatDay } from "../../entities/fields/day";
import { applyDraft, type ComparisonDraft, draftErrors, type FilterEditorProps, type FilterUi, notReadMessage, readDraft, readsAsFilter } from "./filter-change";

const words = copy.lists.filter;

const opLabels: Record<DateFilterOp, string> = { on: words.ops.on, before: words.ops.before, after: words.ops.after, between: words.ops.between };

const ops = dateFilterOps.map((value) => ({ value, label: opLabels[value] }));

const upper: readonly DateFilterOp[] = ["before"];

type Kind = "date" | "ago" | "fromNow";

const kinds = (["date", "ago", "fromNow"] as const).map((value) => ({ value, label: words.dayKinds[value] }));

const signs = { ago: "-", fromNow: "+" } as const;

const kindOf = (text: string): Kind => (text.startsWith(signs.ago) ? "ago" : text.startsWith(signs.fromNow) ? "fromNow" : "date");

const daysText = (text: string) => (kindOf(text) === "date" ? "" : text.slice(1));

const relativeOf = (day: FilterDay | null) => (typeof day === "object" ? day : null);

function boxOf(day: FilterDay | null, other: FilterDay | null = null): string {
  if (day === null || typeof day === "string") return day ?? "";
  const ahead = day.days > 0 || (day.days === 0 && (relativeOf(other)?.days ?? 0) > 0);
  return `${ahead ? signs.fromNow : signs.ago}${Math.abs(day.days)}`;
}

function draftOf(filter: FilterOf<"date"> | undefined): ComparisonDraft<DateFilterOp> {
  if (!filter) return { op: "on", first: "", second: "" };
  if (filter.op === "between") return { op: "between", first: boxOf(filter.from, filter.to), second: boxOf(filter.to, filter.from) };
  return { op: filter.op, first: boxOf(filter.date), second: "" };
}

const partDay = "?";

const wholeNumber = /^\d+$/;

function readDay(text: string): FilterDay | null {
  const kind = kindOf(text);
  const digits = daysText(text).trim();
  const day = kind === "date" ? text : wholeNumber.test(digits) ? { days: Number(`${signs[kind]}${digits}`) || 0 } : null;
  return day !== null && readsAsFilter({ field: "day", type: "date", op: "after", date: day }) ? day : null;
}

const typed = (text: string) => (kindOf(text) !== "date" && daysText(text).trim() === "" ? "" : text);

const typedDraft = (draft: ComparisonDraft<DateFilterOp>) => ({ ...draft, first: typed(draft.first), second: typed(draft.second) });

function filterOf(field: string, draft: ComparisonDraft<DateFilterOp>): FilterOf<"date"> | null {
  const value = readDraft(typedDraft(draft), "between", readDay);
  if (!value) return null;
  if ("one" in value) return draft.op === "between" ? null : { field, type: "date", op: draft.op, date: value.one };
  return { field, type: "date", op: "between", ...value };
}

const hasRelative = (draft: ComparisonDraft<DateFilterOp>) => kindOf(draft.first) !== "date" || (draft.op === "between" && kindOf(draft.second) !== "date");

const between = (from: number, to: number) => (field: string): FilterOf<"date"> => ({ field, type: "date", op: "between", from: { days: from }, to: { days: to } });

const shortcuts = [
  { label: words.shortcut.today, filter: (field: string): FilterOf<"date"> => ({ field, type: "date", op: "on", date: { days: 0 } }) },
  { label: words.shortcut.past(7), filter: between(-7, 0) },
  { label: words.shortcut.past(30), filter: between(-30, 0) },
  { label: words.shortcut.next(7), filter: between(0, 7) },
];

const sameDay = (a: FilterDay | null, b: FilterDay | null) => a === b || (relativeOf(a) !== null && relativeOf(a)?.days === relativeOf(b)?.days);

function sameFilter(a: FilterOf<"date">, b: FilterOf<"date">): boolean {
  if (a.op === "between") return b.op === "between" && sameDay(a.from, b.from) && sameDay(a.to, b.to);
  return b.op !== "between" && b.op === a.op && sameDay(a.date, b.date);
}

const boxText = (box: HTMLInputElement) => (box.validity.badInput ? partDay : box.value);

function DateInput({ id, name, label = "", value, touch, invalid, describedBy, onChange, onLeave }: ComparisonInputProps) {
  const kind = kindOf(value);
  const box = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const pointed = useRef(false);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    box.current?.focus();
  });

  function pick(next: Kind) {
    moveFocus.current = pointed.current && !touch;
    pointed.current = false;
    onChange(next === "date" ? "" : `${signs[next]}${daysText(value)}`);
  }

  const shared = { ref: box, id, name, "aria-label": label, "aria-invalid": invalid || undefined, "aria-describedby": describedBy };
  const days = Number(daysText(value).trim());

  return (
    <>
      <SegmentedControl
        label={words.dayKind(label)}
        options={kinds}
        value={kind}
        onChange={pick}
        onPointerDown={() => {
          pointed.current = true;
        }}
        onKeyDown={() => {
          pointed.current = false;
        }}
        className="flex w-full shrink-0 *:flex-auto"
      />
      {kind === "date" ? (
        <Input
          {...shared}
          type="date"
          value={value === partDay ? "" : value}
          data-empty={value === "" || undefined}
          className="col-start-2 w-full"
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
      ) : (
        <div className="col-start-2 flex min-w-0 items-center gap-icon-label">
          <LineInput
            {...shared}
            {...nativeInput.integer}
            value={daysText(value)}
            className="w-auto field-sizing-content min-w-input-digits-min text-right"
            onChange={(event) => onChange(`${signs[kind]}${event.target.value}`)}
            onBlur={onLeave}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              onLeave();
              if (touch) event.currentTarget.blur();
            }}
          />
          <span className="truncate text-field-label text-muted-foreground">{(kind === "ago" ? words.agoUnit : words.fromNowUnit)(Number.isInteger(days) ? days : 0)}</span>
        </div>
      )}
    </>
  );
}

interface ShortcutsProps {
  field: string;
  filter: FilterOf<"date"> | undefined;
  onPick: (filter: FilterOf<"date">) => void;
}

function Shortcuts({ field, filter, onPick }: ShortcutsProps) {
  return (
    <fieldset aria-label={words.shortcuts} className="grid min-w-0 grid-cols-2 gap-rows">
      {shortcuts.map((shortcut) => {
        const target = shortcut.filter(field);
        const pressed = filter !== undefined && sameFilter(filter, target);
        return (
          <Button
            key={shortcut.label}
            variant="outline"
            aria-pressed={pressed}
            className="min-w-0"
            onClick={() => {
              if (!pressed) onPick(target);
            }}
          >
            <span className="truncate">{shortcut.label}</span>
          </Button>
        );
      })}
    </fieldset>
  );
}

function DateFilter({ field, filter, touch, onChange }: FilterEditorProps<"date">) {
  const [draft, setDraft] = useState(() => draftOf(filter));
  function edit(next: ComparisonDraft<DateFilterOp>) {
    setDraft(next);
    applyDraft(field.key, filterOf(field.key, next), filter !== undefined, onChange);
  }
  const dateError = notReadMessage(field, "date");
  return (
    <Comparison
      ops={ops}
      range="between"
      upper={upper}
      draft={draft}
      errors={draftErrors(typedDraft(draft), "between", readDay, (text) => (kindOf(text) === "date" ? dateError : words.daysError(relativeDaysMax)))}
      name={inputName("filters", field.key)}
      hint={hasRelative(draft) ? words.zeroIsToday : undefined}
      lead={<Shortcuts field={field.key} filter={filter} onPick={(next) => edit(draftOf(next))} />}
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
