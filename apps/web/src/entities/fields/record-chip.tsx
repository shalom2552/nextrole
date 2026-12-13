import { copy, type EntityType } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "../../components/IconButton";
import { colorStyle } from "../../option-lists/OptionBadge";
import { entityIcon } from "../look";
import { recordPath } from "../paths";

interface RecordChipProps {
  type: EntityType;
  id: string;
  name: string;
  icon?: boolean;
  onRemove?: () => void;
}

export function RecordChip({ type, id, name, icon = false, onRemove }: RecordChipProps) {
  const Icon = entityIcon(type);
  return (
    <span
      data-slot="relation-chip"
      style={colorStyle(undefined)}
      className={cn("inline-flex h-chip max-w-full items-center gap-inline rounded-chip bg-option-tint pl-chip-x text-chip text-option-ink", !onRemove && "pr-chip-x")}
    >
      <Link to={recordPath(type, id)} title={name} className="flex min-w-0 items-center gap-inline self-stretch hover:underline">
        {icon && <Icon aria-hidden className="size-icon shrink-0" />}
        <span className="truncate">{name}</span>
      </Link>
      {onRemove && (
        <IconButton
          label={copy.records.relation.remove(name)}
          tooltip={copy.common.remove}
          icon={XIcon}
          tone="default"
          className="size-chip text-option-ink"
          data-hit-area="none"
          onClick={(event) => {
            event.currentTarget.closest("fieldset")?.querySelector<HTMLElement>("[data-add-chip]")?.focus();
            onRemove();
          }}
        />
      )}
    </span>
  );
}
