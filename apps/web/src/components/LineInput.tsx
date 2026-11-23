import type { ChangeEvent, ComponentProps, FocusEvent, KeyboardEvent, PointerEvent } from "react";
import { cn } from "@/lib/utils";

type LineInputProps = Omit<ComponentProps<"textarea">, "rows" | "wrap">;

export function isComposing(event: KeyboardEvent): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

let measure: OffscreenCanvasRenderingContext2D | null = null;

function isCut(box: HTMLTextAreaElement): boolean {
  if (!measure && typeof OffscreenCanvas !== "undefined") measure = new OffscreenCanvas(0, 0).getContext("2d");
  if (!measure) return box.scrollWidth > box.clientWidth;
  const style = getComputedStyle(box);
  measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return measure.measureText(box.value).width > box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

export const numberBoxSize = "field-sizing-content min-w-input-digits-min text-right";

const hasLineBreak = /[\r\n]/;
const lineBreaks = /\r\n|\r|\n/g;

export function LineInput({ className, onKeyDown, onChange, onBlur, onPointerEnter, ...props }: LineInputProps) {
  function keyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    onKeyDown?.(event);
    if (event.key !== "Enter" || isComposing(event)) return;
    const handled = event.defaultPrevented;
    event.preventDefault();
    if (!handled) event.currentTarget.form?.requestSubmit();
  }

  function change(event: ChangeEvent<HTMLTextAreaElement>) {
    const box = event.target;
    if (hasLineBreak.test(box.value)) {
      const { selectionStart, selectionEnd } = box;
      box.value = box.value.replace(lineBreaks, " ");
      box.setSelectionRange(selectionStart, selectionEnd);
    }
    onChange?.(event);
  }

  function blur(event: FocusEvent<HTMLTextAreaElement>) {
    event.currentTarget.scrollLeft = 0;
    onBlur?.(event);
  }

  function pointerEnter(event: PointerEvent<HTMLTextAreaElement>) {
    const box = event.currentTarget;
    if (props.title === undefined) box.title = isCut(box) ? box.value : "";
    onPointerEnter?.(event);
  }

  return (
    <textarea
      data-slot="line-input"
      rows={1}
      wrap="off"
      aria-multiline="false"
      className={cn(
        "block w-full min-w-0 resize-none overflow-x-auto overflow-y-hidden rounded-lg [scrollbar-width:none] border border-input bg-transparent px-2.5 py-0 text-base text-ellipsis whitespace-nowrap transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
        className,
      )}
      onKeyDown={keyDown}
      onChange={change}
      onBlur={blur}
      onPointerEnter={pointerEnter}
      {...props}
    />
  );
}
