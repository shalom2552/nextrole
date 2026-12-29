import type { OptionListRef } from "@nextrole/shared";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { useLast } from "../hooks/use-last";
import { useListDefinition } from "./api";
import { listEditView } from "./ListEditView";

interface ListSheetProps {
  listRef: OptionListRef | null;
  onClose: () => void;
}

export function ListSheet({ listRef, onClose }: ListSheetProps) {
  const current = useLast(listRef);
  const definition = useListDefinition(current ?? "");
  const { content, ...head } = listEditView(definition, onClose);
  return (
    <ResponsiveDialog
      key={current ?? undefined}
      side
      routed
      open={listRef !== null}
      onOpenChange={(open) => !open && onClose()}
      autoFocus={false}
      {...(current ? head : { title: head.title, description: head.description })}
    >
      {current && content}
    </ResponsiveDialog>
  );
}
