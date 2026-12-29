import { copy } from "@nextrole/shared";
import { type Active, type Announcements, closestCenter, DndContext, type DragEndEvent, KeyboardSensor, type Modifier, type Over, type UniqueIdentifier, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon } from "lucide-react";
import { type ReactNode, useMemo, useRef } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { cardRow } from "./CardRow";
import { IconButton } from "./IconButton";
import { grip } from "./drag-start";
import { usePressSensors } from "./press-sensors";

export const ruledRow = cn(cardRow, "col-span-full grid grid-cols-subgrid items-center px-option-row-x py-option-row-y");

const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

export type DragWords = Omit<Announcements, "onDragOver"> & { onDragOver: (active: Active, over: Over) => string };

export function useDragAnnouncements(words: DragWords, own: (active: Active) => UniqueIdentifier | undefined): Announcements {
  const starting = useRef(false);
  return useMemo(
    () => ({
      ...words,
      onDragStart: (event) => {
        starting.current = true;
        return words.onDragStart(event);
      },
      onDragOver: ({ active, over }) => {
        const first = starting.current;
        starting.current = false;
        if (!over || (first && over.id === own(active))) return undefined;
        return words.onDragOver(active, over);
      },
    }),
    [words, own],
  );
}

const ownRow = (active: Active) => active.id;

function sortableWords(ids: readonly string[]): DragWords {
  const name = (row: Active) => String(row.data.current?.label ?? "");
  const place = (row: Active | Over) => copy.common.components.sortable.position(ids.indexOf(String(row.id)) + 1, ids.length);
  return {
    onDragStart: ({ active }) => copy.common.components.sortable.pickedUp(name(active), place(active)),
    onDragOver: (active, over) => copy.common.components.sortable.moved(name(active), place(over)),
    onDragEnd: ({ active, over }) => (over ? copy.common.components.sortable.droppedAt(name(active), place(over)) : copy.common.components.sortable.dropped(name(active))),
    onDragCancel: ({ active }) => copy.common.components.sortable.cancelled(name(active), place(active)),
  };
}

export const useSortableAnnouncements = (ids: readonly string[]) => useDragAnnouncements(sortableWords(ids), ownRow);

export function SortableRows({ ids, onMove, children }: { ids: readonly string[]; onMove: (event: DragEndEvent) => void; children: ReactNode }) {
  const sensors = useSensors(...usePressSensors(), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const announcements = useSortableAnnouncements(ids);
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[verticalOnly]} accessibility={{ announcements }} onDragEnd={onMove}>
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <ul className="col-span-full grid grid-cols-subgrid">{children}</ul>
      </SortableContext>
    </DndContext>
  );
}

export function useSortableRow(id: string, label: string, disabled = false) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled, data: { label } });
  const handle = (
    <TooltipProvider>
      <IconButton
        label={copy.common.components.sortable.move(label)}
        tooltip={copy.common.components.sortable.moveTooltip}
        icon={GripVerticalIcon}
        className="cursor-grab row-idle:opacity-idle"
        disabled={disabled}
        {...grip}
        {...attributes}
        {...listeners}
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
