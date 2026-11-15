import { closestCenter, DndContext, type DragEndEvent, KeyboardSensor, type Modifier, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVerticalIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export const ruledRow =
  "col-span-full grid min-h-option-row grid-cols-subgrid items-center border-b py-option-row-y pr-option-row-end pl-option-row-x";

// Rows only reorder, so a drag never moves one sideways (which would scroll the list's frame and shift the other rows).
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

export function SortableRows({ ids, onMove, children }: { ids: readonly string[]; onMove: (event: DragEndEvent) => void; children: ReactNode }) {
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[verticalOnly]} onDragEnd={onMove}>
      <SortableContext items={[...ids]} strategy={verticalListSortingStrategy}>
        <ul className="col-span-full grid grid-cols-subgrid">{children}</ul>
      </SortableContext>
    </DndContext>
  );
}

export function useSortableRow(id: string, label: string, disabled = false) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled });
  const handle = (
    <Button
      variant="ghost"
      size="icon-sm"
      className="cursor-grab touch-none text-muted-foreground row-idle:opacity-idle"
      aria-label={`Move ${label}`}
      disabled={disabled}
      {...attributes}
      {...listeners}
      // A press held on the handle drags; it never opens the row's menu.
      onPointerDown={(event) => {
        listeners?.onPointerDown?.(event);
        event.stopPropagation();
      }}
      onContextMenu={(event) => event.stopPropagation()}
    >
      <GripVerticalIcon />
    </Button>
  );
  return { rowProps: { ref: setNodeRef, style: { transform: CSS.Transform.toString(transform), transition } }, isDragging, handle };
}
