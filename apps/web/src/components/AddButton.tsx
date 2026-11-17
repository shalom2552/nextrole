import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

// Adds one more to a set shown beside it (relation chips), at the chips' own height and type, as the design's "+ Tag".
export function AddButton(props: Omit<ComponentProps<typeof Button>, "children" | "variant" | "size" | "className">) {
  return (
    <Button variant="outline" size="xs" data-add-chip="" className="h-chip border-dashed px-chip-x text-chip text-muted-foreground" {...props}>
      <PlusIcon />
      Add
    </Button>
  );
}
