import { copy, type Widget, type Width, widthChoices } from "@nextrole/shared";
import { RectangleHorizontalIcon, SquareIcon, Trash2Icon } from "lucide-react";
import { type CSSProperties, memo } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SegmentedControl } from "../../components/SegmentedControl";
import type { Place } from "../drag/board-move";
import type { WidgetKind } from "../kind";
import { WidgetFrame } from "../WidgetFrame";
import type { CardFocus } from "./card-focus";

export interface CardEdit {
  setWidth: (id: string, width: Width) => void;
  remove: (id: string) => void;
  place: Place;
}

interface WidgetCardProps {
  widget: Widget;
  kind: WidgetKind;
  title: string;
  width: number;
  register: CardFocus["register"];
  edit?: CardEdit;
  sizable?: boolean;
  lifted?: boolean;
  hidden?: boolean;
}

const words = copy.dashboard.edit;

const widthIcons = { 1: SquareIcon, 2: RectangleHorizontalIcon };

const widths = widthChoices.map((width) => ({ value: String(width), label: words.widths[width], icon: widthIcons[width] }));

export const WidgetCard = memo(function WidgetCard({ widget, kind, title, width, register, edit, sizable = false, lifted = false, hidden = false }: WidgetCardProps) {
  const shown = { widget, kind, title };
  return (
    <div
      ref={(cell) => register(widget.id, cell)}
      data-slot="dashboard-widget"
      data-widget-id={widget.id}
      data-lifted={lifted ? "" : undefined}
      hidden={hidden}
      tabIndex={-1}
      style={{ "--card-width": width } as CSSProperties}
      className="col-span-(--card-width) grid min-w-0 rounded-card data-lifted:shadow-lg"
    >
      <WidgetFrame shown={shown} strip={edit && <CardStrip widget={widget} title={title} edit={edit} sizable={sizable} />} />
    </div>
  );
});

function CardStrip({ widget, title, edit, sizable }: { widget: Widget; title: string; edit: CardEdit; sizable: boolean }) {
  return (
    <>
      {sizable && (
        <>
          <span aria-hidden className="text-caption text-muted-foreground @max-card-strip/strip:hidden">
            {words.width}
          </span>
          <SegmentedControl label={words.named.width(title)} value={String(widget.width)} options={widths} onChange={(value) => edit.setWidth(widget.id, Number(value) as Width)} />
        </>
      )}
      <Button
        variant="ghost"
        aria-label={words.named.remove(title)}
        data-edit-control="remove"
        className={cn("ms-auto", sizable && "@max-card-strip-label/strip:size-control @max-card-strip-label/strip:px-0 @max-card-strip-label/strip:[&>span]:hidden")}
        onClick={() => edit.remove(widget.id)}
      >
        <Trash2Icon aria-hidden />
        <span>{words.remove}</span>
      </Button>
    </>
  );
}
