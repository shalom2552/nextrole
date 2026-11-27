import { copy, dashboardWidgetLimit, type Widget, type WidgetDraft } from "@nextrole/shared";
import { useId, useRef } from "react";
import { DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";
import type { WidgetKind } from "./kind";
import { widgetKinds } from "./kinds";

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

  function add(kind: WidgetKind) {
    picked.current = { kind: kind.slug, span: kind.span, options: {} };
    onOpenChange(false);
  }

  function afterClose() {
    const draft = picked.current;
    picked.current = null;
    if (draft) onAdd(draft);
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={words.edit.addWidget}
      description={full ? words.gallery.full(dashboardWidgetLimit) : words.gallery.description}
      afterClose={afterClose}
    >
      <DialogViewBody>
        <div className="grid gap-buttons md:grid-cols-2">
          {kinds.map((kind) => (
            <KindTile key={kind.slug} kind={kind} taken={!kind.several && placed.has(kind.slug)} full={full} onAdd={add} />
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
  onAdd: (kind: WidgetKind) => void;
}

function KindTile({ kind, taken, full, onAdd }: KindTileProps) {
  const reasonId = useId();
  const descriptionId = useId();
  const unavailable = taken || full;
  const { icon: Icon } = kind;
  return (
    <button
      type="button"
      data-slot="gallery-kind"
      aria-label={kind.words.title}
      aria-disabled={unavailable || undefined}
      aria-describedby={taken ? `${reasonId} ${descriptionId}` : descriptionId}
      className="group flex min-w-0 flex-col gap-rows rounded-card border bg-background p-card text-left transition-colors hover:bg-row-hover aria-disabled:cursor-default aria-disabled:hover:bg-background"
      onClick={() => !unavailable && onAdd(kind)}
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
