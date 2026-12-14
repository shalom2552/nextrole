import { copy, type Widget, type Width, widthChoices } from "@nextrole/shared";
import { Columns2Icon, Columns3Icon, SquareIcon, Trash2Icon } from "lucide-react";
import { type CSSProperties, memo } from "react";
import { cn } from "@/lib/utils";
import { ChoicePicker } from "../../components/ChoiceField";
import { IconButton } from "../../components/IconButton";
import type { Place } from "../drag/board-move";
import type { WidgetKind } from "../kind";
import { WidgetFrame } from "../WidgetFrame";
import type { CardFocus } from "./card-focus";

export interface CardEdit {
  setWidth: (id: string, width: Width) => void;
  setOptions: (id: string, options: Readonly<Record<string, unknown>>) => void;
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
  columns?: number;
  lifted?: boolean;
  held?: boolean;
}

export const slotLook = "rounded-card outline outline-dashed outline-rule-strong -outline-offset-1";

const words = copy.dashboard.edit;

const widthIcons = { 1: SquareIcon, 2: Columns2Icon, 3: Columns3Icon };

const widths = widthChoices.map((width) => {
  const Icon = widthIcons[width];
  return { value: String(width), label: words.widths[width], lead: <Icon className="size-icon opacity-menu-icon" /> };
});

export const WidgetCard = memo(function WidgetCard({ widget, kind, title, width, register, edit, columns = 1, lifted = false, held = false }: WidgetCardProps) {
  const shown = { widget, kind, title };
  return (
    <div
      ref={(cell) => register(widget.id, cell)}
      data-slot="dashboard-widget"
      data-widget-id={widget.id}
      data-lifted={lifted ? "" : undefined}
      data-drop-slot={held ? "" : undefined}
      tabIndex={-1}
      style={{ "--card-width": width } as CSSProperties}
      className={cn("col-span-(--card-width) grid min-w-0 rounded-card data-lifted:shadow-lg", held && [slotLook, "*:invisible"])}
    >
      <WidgetFrame
        shown={shown}
        editControls={edit && <EditControls widget={widget} title={title} edit={edit} columns={columns} />}
        saveInDraft={edit && ((options) => edit.setOptions(widget.id, options))}
      />
    </div>
  );
});

function EditControls({ widget, title, edit, columns }: { widget: Widget; title: string; edit: CardEdit; columns: number }) {
  const width = Math.min(widget.width, columns) as Width;
  const label = words.named.width(title);
  return (
    <>
      {columns > 1 && (
        <ChoicePicker
          label={label}
          value={String(width)}
          choices={widths.slice(0, columns)}
          align="end"
          onPick={(next) => {
            if (next !== null) edit.setWidth(widget.id, Number(next) as Width);
          }}
          trigger={() => <IconButton label={label} tooltip={words.width} icon={widthIcons[width]} />}
        />
      )}
      <IconButton label={words.named.remove(title)} tooltip={words.remove} icon={Trash2Icon} data-edit-control="remove" onClick={() => edit.remove(widget.id)} />
    </>
  );
}
