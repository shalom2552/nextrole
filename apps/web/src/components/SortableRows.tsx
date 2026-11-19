import { copy } from "@nextrole/shared";
import { type Active, type Announcements, closestCenter, DndContext, type DragEndEvent, KeyboardSensor, type Modifier, type Over, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { cardRow } from "./CardRow";
import { IconButton } from "./IconButton";

// An item row (`cardRow`) laid on its list's columns, set in so the icon buttons at its ends (move, delete) draw their
// icons on the card's text edge (`--spacing-option-row-x`).
export const ruledRow = cn(cardRow, "col-span-full grid grid-cols-subgrid items-center px-option-row-x py-option-row-y");

// Rows only reorder, so a drag never moves one sideways (which would scroll the list's frame and shift the other rows).
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

// dnd-kit's own announcements read out the rows' ids. A drag is over its own row as it starts, which would replace
// "Picked up" before it is read, so that first one says nothing.
function announcements(ids: readonly string[], starting: { current: boolean }): Announcements {
  const name = (row: Active) => String(row.data.current?.label ?? "");
  const place = (row: Active | Over) => copy.common.components.sortable.position(ids.indexOf(String(row.id)) + 1, ids.length);
  return {
    onDragStart: ({ active }) => {
      starting.current = true;
      return copy.common.components.sortable.pickedUp(name(active), place(active));
    },
    onDragOver: ({ active, over }) => {
      const first = starting.current;
      starting.current = false;
      if (!over || (first && over.id === active.id)) return undefined;
      return copy.common.components.sortable.moved(name(active), place(over));
    },
    onDragEnd: ({ active, over }) => (over ? copy.common.components.sortable.droppedAt(name(active), place(over)) : copy.common.components.sortable.dropped(name(active))),
    onDragCancel: ({ active }) => copy.common.components.sortable.cancelled(name(active), place(active)),
  };
}

export function SortableRows({ ids, onMove, children }: { ids: readonly string[]; onMove: (event: DragEndEvent) => void; children: ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const starting = useRef(false);
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[verticalOnly]}
      accessibility={{ announcements: announcements(ids, starting) }}
      onDragEnd={onMove}
    >
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <ul className="col-span-full grid grid-cols-subgrid">{children}</ul>
      </SortableContext>
    </DndContext>
  );
}

export function useSortableRow(id: string, label: string, disabled = false) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled, data: { label } });
  // Its own provider, as rows may render outside the shell's (`AppShell`).
  const handle = (
    <TooltipProvider>
      <IconButton
        label={copy.common.components.sortable.move(label)}
        tooltip={copy.common.components.sortable.moveTooltip}
        icon={GripVerticalIcon}
        className="cursor-grab touch-none row-idle:opacity-idle"
        disabled={disabled}
        {...attributes}
        {...listeners}
        // A press held on the handle drags; it never opens the row's menu.
        onPointerDown={(event) => {
          listeners?.onPointerDown?.(event);
          event.stopPropagation();
        }}
        onContextMenu={(event) => event.stopPropagation()}
      />
    </TooltipProvider>
  );
  return { rowProps: { ref: setNodeRef, style: { transform: CSS.Transform.toString(transform), transition } }, isDragging, handle };
}
