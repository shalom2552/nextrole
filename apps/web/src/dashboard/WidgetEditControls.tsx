import { copy, type DashboardEdit, type Widget, type WidgetSpan, widgetSpans } from "@nextrole/shared";
import { ArrowDownIcon, ArrowLeftIcon, ArrowRightIcon, ArrowUpIcon, type LucideIcon, XIcon } from "lucide-react";
import { IconButton } from "../components/IconButton";
import { SegmentedControl } from "../components/SegmentedControl";

export type EditControl = "earlier" | "later" | "remove" | "grip";

export type SendEdit = (edit: DashboardEdit, control?: EditControl) => void;

interface WidgetEditControlsProps {
  widget: Widget;
  span: WidgetSpan;
  columns: number;
  earlier: string | undefined;
  later: string | undefined;
  onEdit: SendEdit;
}

const words = copy.dashboard.edit;

export function WidgetEditControls({ widget, span, columns, earlier, later, onEdit }: WidgetEditControlsProps) {
  const across = columns > 1;
  const move = (control: "earlier" | "later", to: string | undefined) => () => {
    if (to !== undefined) onEdit({ move: { id: widget.id, to } }, control);
  };
  return (
    <>
      {across && (
        <SegmentedControl
          label={words.width}
          value={String(span)}
          options={widgetSpans
            .filter((one) => one <= columns)
            .map((one) => ({ value: String(one), label: copy.dashboard.sizes[one], short: words.sizeLetters[one] }))}
          onChange={(value) => onEdit({ resize: { id: widget.id, span: Number(value) as WidgetSpan } })}
        />
      )}
      <div className="ms-auto flex shrink-0 items-center gap-buttons">
        <MoveButton control="earlier" label={across ? words.moveEarlier : words.moveUp} icon={across ? ArrowLeftIcon : ArrowUpIcon} atEnd={earlier === undefined} onPress={move("earlier", earlier)} />
        <MoveButton control="later" label={across ? words.moveLater : words.moveDown} icon={across ? ArrowRightIcon : ArrowDownIcon} atEnd={later === undefined} onPress={move("later", later)} />
        <IconButton label={words.remove} icon={XIcon} data-edge="end" data-edit-control="remove" onClick={() => onEdit({ remove: widget.id }, "remove")} />
      </div>
    </>
  );
}

interface MoveButtonProps {
  control: "earlier" | "later";
  label: string;
  icon: LucideIcon;
  atEnd: boolean;
  onPress: () => void;
}

function MoveButton({ control, label, icon, atEnd, onPress }: MoveButtonProps) {
  return <IconButton label={label} icon={icon} aria-disabled={atEnd || undefined} data-edit-control={control} onClick={onPress} />;
}
