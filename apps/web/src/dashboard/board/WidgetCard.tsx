import { copy, type Widget, type Width } from "@nextrole/shared";
import { Trash2Icon } from "lucide-react";
import { type CSSProperties, memo, useState } from "react";
import { cn } from "@/lib/utils";
import { IconButton } from "../../components/IconButton";
import type { Place } from "../drag/board-move";
import { hidesWhenEmpty, type WidgetKind } from "../kind";
import { EmptyReport } from "../WidgetEmpty";
import { WidgetFrame } from "../WidgetFrame";
import type { CardFocus } from "./card-focus";

export interface CardActs {
  setWidth: (id: string, width: Width) => void;
  remove: (id: string) => void;
}

export interface CardEdit extends CardActs {
  setOptions: (id: string, options: Readonly<Record<string, unknown>>) => void;
  place: Place;
}

export interface CardMenu {
  width: Width;
  columns: number;
  setWidth: (width: Width) => void;
  remove: () => void;
}

interface WidgetCardProps {
  widget: Widget;
  kind: WidgetKind;
  title: string;
  width: number;
  register: CardFocus["register"];
  acts: CardActs;
  edit?: CardEdit | undefined;
  columns?: number;
  lifted?: boolean;
  held?: boolean;
}

export const slotLook = "rounded-card outline outline-dashed outline-rule-strong -outline-offset-1";

const words = copy.dashboard.edit;

export const WidgetCard = memo(function WidgetCard({ widget, kind, title, width, register, acts, edit, columns = 1, lifted = false, held = false }: WidgetCardProps) {
  const shown = { widget, kind, title };
  const [empty, setEmpty] = useState(false);
  const gone = empty && hidesWhenEmpty(kind, widget.options);
  const act = edit ?? acts;
  const menu: CardMenu = {
    width: Math.min(widget.width, columns) as Width,
    columns,
    setWidth: (next) => act.setWidth(widget.id, next),
    remove: () => act.remove(widget.id),
  };
  return (
    <div
      ref={(cell) => register(widget.id, cell)}
      data-slot="dashboard-widget"
      data-widget-id={widget.id}
      data-lifted={lifted ? "" : undefined}
      data-drop-slot={held ? "" : undefined}
      data-gone={gone ? "" : undefined}
      hidden={gone && !edit}
      tabIndex={-1}
      style={{ "--card-width": width } as CSSProperties}
      className={cn("col-span-(--card-width) grid min-w-0 rounded-card data-lifted:shadow-lg", held && [slotLook, "*:invisible"])}
    >
      <EmptyReport.Provider value={setEmpty}>
        <WidgetFrame
          shown={shown}
          menu={menu}
          empty={empty}
          editControls={edit && <IconButton label={words.named.remove(title)} tooltip={words.remove} icon={Trash2Icon} data-edit-control="remove" onClick={menu.remove} />}
          saveInDraft={edit && ((options) => edit.setOptions(widget.id, options))}
        />
      </EmptyReport.Provider>
    </div>
  );
});
