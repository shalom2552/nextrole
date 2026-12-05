import { copy, type Width, widthChoices } from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import { type CSSProperties, memo } from "react";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "../../components/SegmentedControl";
import type { ShownWidget } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";

export interface CardEdit {
  setWidth: (id: string, width: Width) => void;
  remove: (id: string) => void;
}

interface WidgetCardProps {
  shown: ShownWidget;
  width: number;
  edit?: CardEdit;
  sizable?: boolean;
}

const words = copy.dashboard.edit;

const widths = widthChoices.map((width) => ({ value: String(width), label: words.widths[width], short: String(width) }));

export const WidgetCard = memo(function WidgetCard({ shown, width, edit, sizable = false }: WidgetCardProps) {
  return (
    <div
      data-slot="dashboard-widget"
      data-widget-id={shown.widget.id}
      tabIndex={-1}
      style={{ "--card-width": width } as CSSProperties}
      className="col-span-(--card-width) grid min-w-0 rounded-card"
    >
      <WidgetFrame shown={shown} strip={edit && <CardStrip shown={shown} edit={edit} sizable={sizable} />} />
    </div>
  );
});

function CardStrip({ shown: { widget, title }, edit, sizable }: { shown: ShownWidget; edit: CardEdit; sizable: boolean }) {
  return (
    <>
      {sizable && (
        <>
          <span aria-hidden className="text-caption text-muted-foreground">
            {words.width}
          </span>
          <SegmentedControl label={words.named.width(title)} value={String(widget.width)} options={widths} onChange={(value) => edit.setWidth(widget.id, Number(value) as Width)} />
        </>
      )}
      <Button variant="ghost" aria-label={words.named.remove(title)} data-edit-control="remove" className="ms-auto" onClick={() => edit.remove(widget.id)}>
        <Trash2Icon aria-hidden />
        {words.remove}
      </Button>
    </>
  );
}
