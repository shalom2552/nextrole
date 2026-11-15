import { PlusIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";

// Adds one more to a set shown beside it (linked records, relation chips).
export function AddButton(props: Omit<ComponentProps<typeof Button>, "children" | "variant" | "size" | "className">) {
  return (
    <Button variant="outline" size="sm" className="border-dashed text-muted-foreground" {...props}>
      <PlusIcon />
      Add
    </Button>
  );
}
