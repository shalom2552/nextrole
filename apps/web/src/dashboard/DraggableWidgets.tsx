import { copy, type DashboardEdit } from "@nextrole/shared";
import { DndContext, type DragEndEvent, DragOverlay, type DragStartEvent, MouseSensor, pointerWithin, useDraggable, useDroppable, useSensor, useSensors } from "@dnd-kit/core";
import { GripVerticalIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, type Ref, useCallback, useMemo, useState } from "react";
import { IconButton } from "../components/IconButton";
import { mouseDrag, ownRow, sortableWords, useDragAnnouncements } from "../components/SortableRows";
import type { SendEdit } from "./WidgetEditControls";

export type InsertSide = "before" | "after";

export function dropMove(ids: readonly string[], dragged: string, over: string | null | undefined): { edit: DashboardEdit; side: InsertSide } | null {
  if (over == null) return null;
  const from = ids.indexOf(dragged);
  const to = ids.indexOf(over);
  if (from < 0 || to < 0 || from === to) return null;
  return { edit: { move: { id: dragged, to: over } }, side: from < to ? "after" : "before" };
}

interface DraggableWidgetsProps {
  ids: readonly string[];
  onEdit: SendEdit;
  overlay: (id: string) => ReactNode;
  children: ReactNode;
}

export function DraggableWidgets({ ids, onEdit, overlay, children }: DraggableWidgetsProps) {
  const sensors = useSensors(useSensor(MouseSensor, mouseDrag));
  const order = ids.join(" ");
  const words = useMemo(() => sortableWords(order.split(" ")), [order]);
  const announcements = useDragAnnouncements(words, ownRow);
  const accessibility = useMemo(() => ({ announcements }), [announcements]);
  const [dragged, setDragged] = useState<string | null>(null);
  const started = ({ active }: DragStartEvent) => setDragged(String(active.id));
  const ended = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    const drop = dropMove(ids, String(active.id), over && String(over.id));
    if (drop) onEdit(drop.edit, "grip");
  };

  return (
    <DndContext sensors={sensors} collisionDetection={pointerWithin} accessibility={accessibility} onDragStart={started} onDragEnd={ended} onDragCancel={() => setDragged(null)}>
      {children}
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div inert aria-hidden data-slot="widget-overlay" className="grid h-full">
            {overlay(dragged)}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}

type GripProps = { title: string; ref?: Ref<HTMLButtonElement> } & Omit<ComponentProps<"button">, "ref" | "title">;

export function Grip({ title, ...props }: GripProps) {
  const sortable = copy.common.components.sortable;
  return <IconButton label={sortable.move(title)} tooltip={sortable.moveTooltip} icon={GripVerticalIcon} tabIndex={-1} data-edge="start" data-edit-control="grip" className="cursor-grab" {...props} />;
}

export function useWidgetDrag(id: string, ids: readonly string[], title: string, enabled: boolean) {
  const drag = useDraggable({ id, disabled: !enabled, data: { label: copy.dashboard.widgetName(title) } });
  const drop = useDroppable({ id, disabled: !enabled });
  const { setNodeRef: dragNode } = drag;
  const { setNodeRef: dropNode } = drop;
  const ref = useCallback(
    (node: HTMLElement | null) => {
      dragNode(node);
      dropNode(node);
    },
    [dragNode, dropNode],
  );
  const insert = drop.isOver && drop.active ? dropMove(ids, String(drop.active.id), id)?.side : undefined;
  const grip = enabled ? <Grip title={title} ref={drag.setActivatorNodeRef} {...drag.listeners} /> : null;
  return { ref, dragging: drag.isDragging, insert, grip };
}
