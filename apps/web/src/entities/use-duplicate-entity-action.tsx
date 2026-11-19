import { copy, type EntityRecord, type EntityType } from "@nextrole/shared";
import { useNavigate } from "@tanstack/react-router";
import { CopyIcon } from "lucide-react";
import type { Action } from "../components/Actions";
import { useDuplicateEntity } from "./api";
import { recordPath } from "./paths";

export function useDuplicateEntityAction(type: EntityType, record: EntityRecord, oneLine: string): Action | null {
  const navigate = useNavigate();
  const duplicate = useDuplicateEntity(type, oneLine);
  if (!type.duplicate) return null;
  return {
    label: copy.records.delete.duplicate(type.labels),
    icon: CopyIcon,
    disabled: duplicate.isPending,
    // A failure toasts through `errorToast`.
    onClick: () => void duplicate.mutateAsync(record.id).then(({ data }) => navigate({ to: recordPath(type, data.id) }), () => {}),
  };
}
