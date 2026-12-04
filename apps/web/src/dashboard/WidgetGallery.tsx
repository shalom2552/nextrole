import { copy, dashboardWidgetLimit, type Widget, type WidgetDraft } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useId, useRef } from "react";
import { canHover } from "@/lib/can-hover";
import { SheetBody } from "../components/picker/PickerSurface";
import { DialogViewBody, ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { useBelow } from "../hooks/use-below";
import { type AskedOption, askedOption, isPickerOption, type WidgetKind } from "./kind";
import { widgetKinds } from "./kinds";
import { WidgetChoiceList } from "./WidgetChoiceList";

const words = copy.dashboard;

interface WidgetGalleryProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  widgets: readonly Widget[];
  onAdd: (draft: WidgetDraft) => void;
  kinds?: readonly WidgetKind[];
}

export function WidgetGallery({ open, onOpenChange, widgets, onAdd, kinds = widgetKinds }: WidgetGalleryProps) {
  const full = widgets.length >= dashboardWidgetLimit;
  const placed = new Set(widgets.map((widget) => widget.kind));
  const picked = useRef<WidgetDraft | null>(null);
  const leaving = useRef<string | null>(null);
  const navigate = useNavigate();

  function add(kind: WidgetKind, options: Readonly<Record<string, unknown>> = {}) {
    picked.current = { kind: kind.slug, span: kind.span, options: { ...options } };
    onOpenChange(false);
  }

  function leave(to: string) {
    leaving.current = to;
    onOpenChange(false);
  }

  function afterClose() {
    const draft = picked.current;
    const to = leaving.current;
    picked.current = null;
    leaving.current = null;
    if (draft) onAdd(draft);
    if (to !== null) void navigate({ to });
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={words.edit.addWidget}
      description={full ? words.gallery.full(dashboardWidgetLimit) : words.gallery.description}
      wide
      afterClose={afterClose}
    >
      <DialogViewBody>
        <div className="grid gap-buttons md:grid-cols-2">
          {kinds.map((kind) => (
            <KindTile key={kind.slug} kind={kind} taken={!kind.several && placed.has(kind.slug)} full={full} onAdd={add} onLeave={leave} />
          ))}
        </div>
      </DialogViewBody>
    </ResponsiveDialog>
  );
}

interface KindTileProps {
  kind: WidgetKind;
  taken: boolean;
  full: boolean;
  onAdd: (kind: WidgetKind, options?: Readonly<Record<string, unknown>>) => void;
  onLeave: (to: string) => void;
}

function KindTile({ kind, taken, full, onAdd, onLeave }: KindTileProps) {
  const reasonId = useId();
  const descriptionId = useId();
  const stack = useDialogStack();
  const unavailable = taken || full;
  const { icon: Icon } = kind;
  const asked = askedOption(kind);

  function pick() {
    if (unavailable) return;
    if (!asked || !stack) return onAdd(kind);
    const [key, option] = asked;
    stack.push({ title: option.title, step: true, content: <AskStep name={key} option={option} onPick={(value) => onAdd(kind, { [key]: value })} onLeave={onLeave} /> });
  }

  return (
    <button
      type="button"
      data-slot="gallery-kind"
      aria-label={kind.words.title}
      aria-disabled={unavailable || undefined}
      aria-describedby={taken ? `${reasonId} ${descriptionId}` : descriptionId}
      className="group flex min-w-0 flex-col gap-rows rounded-card border bg-background p-card text-start transition-colors hover:bg-row-hover aria-disabled:cursor-default aria-disabled:hover:bg-background"
      onClick={pick}
    >
      <span className="flex w-full min-w-0 items-center gap-icon-label">
        <span aria-hidden className="grid size-gallery-icon shrink-0 place-items-center rounded-item bg-primary-tint text-primary-ink group-aria-disabled:opacity-disabled">
          <Icon className="size-icon" />
        </span>
        <span className="min-w-0 flex-1 truncate text-row-title group-aria-disabled:opacity-disabled">{kind.words.title}</span>
        {taken && (
          <span id={reasonId} className="inline-flex h-chip shrink-0 items-center rounded-chip bg-surface-2 px-chip-x text-chip text-muted-foreground">
            {words.gallery.onDashboard}
          </span>
        )}
      </span>
      <span id={descriptionId} data-slot="gallery-kind-description" className="text-caption text-muted-foreground group-aria-disabled:opacity-disabled">
        {kind.words.description}
      </span>
    </button>
  );
}

interface AskStepProps {
  name: string;
  option: AskedOption[1];
  onPick: (value: unknown) => void;
  onLeave: (to: string) => void;
}

function AskStep({ name, option, onPick, onLeave }: AskStepProps) {
  const touch = useBelow("md");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!touch && canHover()) root.current?.querySelector<HTMLElement>("[data-picker-search]")?.focus();
  }, [touch]);
  return (
    <div ref={root} className="contents">
      <SheetBody slot="widget-ask">
        {isPickerOption(option) ? (
          <option.Picker value={undefined} touch={touch} onPick={onPick} />
        ) : (
          <WidgetChoiceList name={name} option={option} value={undefined} touch={touch} onPick={onPick} onLeave={onLeave} />
        )}
      </SheetBody>
    </div>
  );
}
