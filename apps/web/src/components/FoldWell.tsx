import type { AnimationEvent, ReactNode } from "react";
import { useExit } from "../hooks/use-exit";
import { motionIsReduced } from "../settings/motion";
import { useSheetFlexible } from "./ResponsiveDialog";

interface FoldWellProps {
  open: boolean;
  id?: string;
  label?: string;
  scrollOnOpen?: boolean;
  fieldLook?: boolean;
  className?: string;
  children: ReactNode;
}

export function FoldWell({ open, id, label, scrollOnOpen = false, fieldLook = false, className, children }: FoldWellProps) {
  const exit = useExit(open || null);
  useSheetFlexible(open || exit.value !== null);
  if (!exit.value) return null;

  function settled(event: AnimationEvent<HTMLElement>) {
    exit.props.onAnimationEnd(event);
    if (scrollOnOpen && open && event.target === event.currentTarget) {
      event.currentTarget.scrollIntoView({ block: "nearest", behavior: motionIsReduced() ? "auto" : "smooth" });
    }
  }

  const inner = (
    <div className="min-h-0 overflow-hidden">
      <div data-slot="fold-well-body" data-fill-row={fieldLook ? "" : undefined} data-field-look={fieldLook ? "" : undefined} className={className}>
        {children}
      </div>
    </div>
  );

  if (label !== undefined) {
    return (
      <fieldset {...exit.props} onAnimationEnd={settled} id={id} aria-label={label} data-slot="fold-well" className="m-0 min-w-0 border-0 p-0">
        {inner}
      </fieldset>
    );
  }

  return (
    <div {...exit.props} onAnimationEnd={settled} id={id} data-slot="fold-well">
      {inner}
    </div>
  );
}
