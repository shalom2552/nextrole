import { copy, dashboardWidgetLimit, type Widget } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { type RefObject, useId, useRef, useState } from "react";
import { DialogViewBody, ResponsiveDialog, useDialogStack } from "../components/ResponsiveDialog";
import { SkeletonLines } from "../components/SkeletonLines";
import { TitledCard } from "../components/TitledCard";
import { Tag } from "../components/Tag";
import type { Carry, Landing } from "./drag/use-board-drag";
import { type AskedOption, askedOption, type WidgetKind } from "./kind";
import { widgetKinds } from "./kinds";
import { PickerDialog, type WindowPick } from "./WidgetFrame";
import { WidgetPicker } from "./WidgetPicker";

const words = copy.dashboard;

export type WidgetDraft = Pick<Widget, "kind" | "width" | "options">;

interface WidgetGalleryProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  widgets: readonly Widget[];
  onAdd: (draft: WidgetDraft, at?: Landing) => void;
  onFill: (id: string, options: Readonly<Record<string, unknown>>) => void;
  onTakeBack: () => void;
  carry?: RefObject<Carry | null>;
  kinds?: readonly WidgetKind[];
}

interface Ask {
  asked: AskedOption;
  id: string;
}

const draftOf = (kind: WidgetKind, options: Readonly<Record<string, unknown>> = {}): WidgetDraft => ({ kind: kind.slug, width: kind.width, options: { ...options } });

export function WidgetGallery({ open, onOpenChange, widgets, onAdd, onFill, onTakeBack, carry, kinds = widgetKinds }: WidgetGalleryProps) {
  const full = widgets.length >= dashboardWidgetLimit;
  const placed = new Set(widgets.map((widget) => widget.kind));
  const taken = (kind: WidgetKind) => !kind.several && placed.has(kind.slug);
  const shown = [...kinds].sort((a, b) => Number(taken(a)) - Number(taken(b)) || a.rank - b.rank || a.slug.localeCompare(b.slug));
  const picked = useRef<(() => void) | null>(null);
  const leaving = useRef<string | null>(null);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [asking, setAsking] = useState(false);
  const navigate = useNavigate();

  function add(kind: WidgetKind, options?: Readonly<Record<string, unknown>>) {
    picked.current = () => onAdd(draftOf(kind, options));
    onOpenChange(false);
  }

  function fill({ asked: [key], id }: Ask, value: unknown) {
    picked.current = () => onFill(id, { [key]: value });
    setAsking(false);
  }

  function takeBack() {
    setAsking(false);
    onTakeBack();
  }

  function leave(to: string) {
    leaving.current = to;
    onOpenChange(false);
  }

  function afterClose() {
    const send = picked.current;
    const to = leaving.current;
    picked.current = null;
    leaving.current = null;
    send?.();
    if (to !== null) void navigate({ to });
  }

  function landed(kind: WidgetKind, at: Landing | null) {
    if (!at) {
      onOpenChange(true);
      return;
    }
    onAdd(draftOf(kind), at);
    const asked = askedOption(kind);
    if (!asked) return;
    setAsk({ asked, id: at.id });
    setAsking(true);
  }

  function lift(kind: WidgetKind, down: PointerEvent, tile: HTMLElement) {
    carry?.current?.start(down, tile, {
      widget: draftOf(kind),
      title: kind.words.title,
      preview: (
        <TitledCard title={kind.words.title} icon={kind.icon}>
          <SkeletonLines captions={2} />
        </TitledCard>
      ),
      lifted: () => onOpenChange(false),
      landed: (at) => landed(kind, at),
    });
  }

  const askPick: WindowPick = {
    picker: () => ({
      onPick: (value) => ask && fill(ask, value),
      onLeave: (to) => {
        takeBack();
        leave(to);
      },
    }),
    afterClose,
  };

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title={words.edit.addWidget}
        description={full ? words.gallery.full(dashboardWidgetLimit) : undefined}
        wide
        tall
        afterClose={afterClose}
      >
        <DialogViewBody>
          <div className="grid gap-buttons md:grid-cols-2">
            {shown.map((kind) => (
              <KindTile key={kind.slug} kind={kind} taken={taken(kind)} full={full} onAdd={add} onLeave={leave} onLift={lift} />
            ))}
          </div>
        </DialogViewBody>
      </ResponsiveDialog>
      {ask && <PickerDialog name={ask.asked[0]} option={ask.asked[1]} value={undefined} pick={askPick} open={asking} onOpenChange={(next) => (next ? setAsking(true) : takeBack())} />}
    </>
  );
}

interface KindTileProps {
  kind: WidgetKind;
  taken: boolean;
  full: boolean;
  onAdd: (kind: WidgetKind, options?: Readonly<Record<string, unknown>>) => void;
  onLeave: (to: string) => void;
  onLift: (kind: WidgetKind, down: PointerEvent, tile: HTMLElement) => void;
}

function KindTile({ kind, taken, full, onAdd, onLeave, onLift }: KindTileProps) {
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
    stack.push({ title: option.title, step: true, content: <WidgetPicker name={key} option={option} value={undefined} onPick={(value) => onAdd(kind, { [key]: value })} onLeave={onLeave} /> });
  }

  return (
    <button
      type="button"
      data-slot="gallery-kind"
      aria-label={kind.words.title}
      aria-disabled={unavailable || undefined}
      aria-describedby={taken ? `${reasonId} ${descriptionId}` : descriptionId}
      className="flex min-w-0 flex-col gap-rows rounded-card border bg-background p-card text-start transition-colors hover:bg-row-hover aria-disabled:cursor-default aria-disabled:opacity-disabled aria-disabled:hover:bg-background"
      onClick={pick}
      onPointerDown={unavailable ? undefined : (event) => onLift(kind, event.nativeEvent, event.currentTarget)}
    >
      <span className="flex w-full min-w-0 items-center gap-icon-label">
        <span aria-hidden className="grid size-gallery-icon shrink-0 place-items-center rounded-item bg-primary-tint text-primary-ink">
          <Icon className="size-icon" />
        </span>
        <span className="min-w-0 flex-1 truncate text-row-title">{kind.words.title}</span>
        {taken && <Tag id={reasonId}>{words.gallery.onDashboard}</Tag>}
      </span>
      <span id={descriptionId} data-slot="gallery-kind-description" className="text-caption text-muted-foreground">
        {kind.words.description}
      </span>
    </button>
  );
}
