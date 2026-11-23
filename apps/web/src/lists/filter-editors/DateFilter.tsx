import { type DateFilterOp, dateFilterOps, type FilterDay, type FilterOf, copy, relativeDaysMax } from "@nextrole/shared";
import { CheckIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LineInput, numberBoxSize } from "../../components/LineInput";
import { inputName, nativeInput } from "../../components/native-input";
import { SegmentedControl, segmentedFill } from "../../components/SegmentedControl";
import { Comparison, type ComparisonInputProps } from "./Comparison";
import { DateBox } from "../../entities/fields/controls";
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

const noFilter: ComparisonDraft<DateFilterOp> = { op: "on", first: "", second: "" };

function draftOf(filter: FilterOf<"date"> | undefined): ComparisonDraft<DateFilterOp> {
  if (!filter) return noFilter;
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

const withoutBareSign = (text: string) => (kindOf(text) !== "date" && daysText(text).trim() === "" ? "" : text);

const withoutBareSigns = (draft: ComparisonDraft<DateFilterOp>) => ({ ...draft, first: withoutBareSign(draft.first), second: withoutBareSign(draft.second) });

const isBlank = (text: string) => withoutBareSign(text).trim() === "";

function filterOf(field: string, draft: ComparisonDraft<DateFilterOp>): FilterOf<"date"> | null {
  const value = readDraft(withoutBareSigns(draft), "between", readDay);
  if (!value) return null;
  if ("one" in value) return draft.op === "between" ? null : { field, type: "date", op: draft.op, date: value.one };
  return { field, type: "date", op: "between", ...value };
}

const hasRelative = (draft: ComparisonDraft<DateFilterOp>) => kindOf(draft.first) !== "date" || (draft.op === "between" && kindOf(draft.second) !== "date");

const ago = (days: number) => `${signs.ago}${days}`;

const fromNow = (days: number) => `${signs.fromNow}${days}`;

const shortcuts: readonly { label: string; draft: ComparisonDraft<DateFilterOp> }[] = [
  { label: words.shortcut.today, draft: { op: "on", first: ago(0), second: "" } },
  { label: words.shortcut.past(7), draft: { op: "between", first: ago(7), second: ago(0) } },
  { label: words.shortcut.past(30), draft: { op: "between", first: ago(30), second: ago(0) } },
  { label: words.shortcut.next(7), draft: { op: "between", first: fromNow(0), second: fromNow(7) } },
];

const sameDay = (a: FilterDay | null, b: FilterDay | null) => a === b || (relativeOf(a) !== null && relativeOf(a)?.days === relativeOf(b)?.days);

function sameFilter(a: FilterOf<"date">, b: FilterOf<"date">): boolean {
  if (a.op === "between") return b.op === "between" && sameDay(a.from, b.from) && sameDay(a.to, b.to);
  return b.op !== "between" && b.op === a.op && sameDay(a.date, b.date);
}

const boxText = (box: HTMLInputElement) => (box.validity.badInput ? partDay : box.value);

function DateInput({ id, name, label, end, value, touch, invalid, describedBy, onChange, onLeave }: ComparisonInputProps) {
  const kind = kindOf(value);
  const box = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const pickedByPointer = useRef(false);
  const moveFocus = useRef(false);

  useEffect(() => {
    if (!moveFocus.current) return;
    moveFocus.current = false;
    box.current?.focus();
  });

  function pick(next: Kind) {
    const nothingTyped = daysText(value).trim() === "";
    moveFocus.current = pickedByPointer.current && (!touch || (next !== "date" && nothingTyped));
    pickedByPointer.current = false;
    onChange(next === "date" ? "" : `${signs[next]}${daysText(value)}`);
  }

  const boxProps = { ref: box, id, name, "aria-label": label, "aria-invalid": invalid || undefined };
  const days = Number(daysText(value).trim());
  const unitId = `${id}-unit`;

  return (
    <>
      <SegmentedControl
        label={end === undefined ? words.dayType : words.dayKind(end)}
        options={kinds}
        value={kind}
        onChange={pick}
        onPointerDown={() => {
          pickedByPointer.current = true;
        }}
        onKeyDown={() => {
          pickedByPointer.current = false;
        }}
        className={segmentedFill}
      />
      {kind === "date" ? (
        <DateBox className="col-start-2">
          <Input
            {...boxProps}
            aria-describedby={describedBy}
            type="date"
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
        </DateBox>
      ) : (
        <div className="col-start-2 flex min-w-0 items-center gap-icon-label">
          <LineInput
            {...boxProps}
            {...nativeInput.integer}
            aria-describedby={[unitId, describedBy].filter(Boolean).join(" ")}
            value={daysText(value)}
            className={cn("w-auto", numberBoxSize)}
            onChange={(event) => onChange(`${signs[kind]}${event.target.value}`)}
            onBlur={onLeave}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              onLeave();
              if (touch) event.currentTarget.blur();
            }}
          />
          <label id={unitId} htmlFor={id} className="truncate text-field-label text-muted-foreground">
            {(kind === "ago" ? words.agoUnit : words.fromNowUnit)(Number.isInteger(days) ? days : 0)}
          </label>
        </div>
      )}
    </>
  );
}

interface ShortcutsProps {
  field: string;
  filter: FilterOf<"date"> | undefined;
  onPick: (draft: ComparisonDraft<DateFilterOp>) => void;
}

function Shortcuts({ field, filter, onPick }: ShortcutsProps) {
  return (
    <fieldset aria-label={words.shortcuts} className="grid min-w-0 grid-cols-2 gap-rows">
      {shortcuts.map((shortcut) => {
        const target = filterOf(field, shortcut.draft);
        const pressed = filter !== undefined && target !== null && sameFilter(filter, target);
        return (
          <Button key={shortcut.label} variant="outline" aria-pressed={pressed} className="min-w-0" onClick={() => onPick(pressed ? noFilter : shortcut.draft)}>
            {pressed && <CheckIcon aria-hidden />}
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
      errors={draftErrors(withoutBareSigns(draft), "between", readDay, (text) => (kindOf(text) === "date" ? dateError : words.daysError(relativeDaysMax)))}
      name={inputName("filters", field.key)}
      hint={words.zeroIsToday}
      hintShown={hasRelative(draft)}
      blank={isBlank}
      lead={<Shortcuts field={field.key} filter={filter} onPick={edit} />}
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
  const [lowDays, highDays] = [relativeOf(low)?.days, relativeOf(high)?.days];
  if (lowDays !== undefined && lowDays < 0 && highDays === 0) return words.pastDays(-lowDays);
  if (lowDays === 0 && highDays !== undefined && highDays > 0) return words.nextDays(highDays);
  const [first, last] = [dayWords(low), dayWords(high)];
  return first === last ? first : words.range(first, last);
}

export const dateFilter: FilterUi<"date"> = { condition, Editor: DateFilter };
