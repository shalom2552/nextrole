import { copy } from "@nextrole/shared";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IconButton } from "../components/IconButton";
import type { Step } from "../components/swipe";
import type { ViewShape } from "./views";

interface CalendarStepsProps {
  shape: Pick<ViewShape, "previous" | "next">;
  onToday: () => void;
  onStep: (by: Step) => void;
  className?: string;
}

export function CalendarSteps({ shape, onToday, onStep, className }: CalendarStepsProps) {
  return (
    <>
      <Button variant="outline" onClick={onToday}>
        {copy.common.when.today}
      </Button>
      <div data-joined="" className={cn("flex shrink-0", className)}>
        <IconButton label={shape.previous} icon={ChevronLeftIcon} variant="outline" size="icon" onClick={() => onStep(-1)} />
        <IconButton label={shape.next} icon={ChevronRightIcon} variant="outline" size="icon" onClick={() => onStep(1)} />
      </div>
    </>
  );
}
