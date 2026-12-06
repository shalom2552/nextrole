import { type ChangeEvent, type ComponentProps, type FocusEvent, type KeyboardEvent, type PointerEvent, useState } from "react";
import { isComposingKey } from "@/lib/key-target";
import { cn } from "@/lib/utils";

type LineInputProps = Omit<ComponentProps<"textarea">, "rows" | "wrap"> & { hint?: string };

export function isComposing(event: KeyboardEvent): boolean {
  return isComposingKey(event.nativeEvent);
}

let measure: OffscreenCanvasRenderingContext2D | null = null;

function isCut(box: HTMLTextAreaElement): boolean {
  const style = getComputedStyle(box);
  if (style.whiteSpace !== "nowrap") return box.scrollHeight > box.clientHeight + 1;
  if (!measure && typeof OffscreenCanvas !== "undefined") measure = new OffscreenCanvas(0, 0).getContext("2d");
  if (!measure) return box.scrollWidth > box.clientWidth;
  measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return measure.measureText(box.value).width > box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

export const numberBoxSize = "field-sizing-content min-w-input-digits-min text-right";

const hasLineBreak = /[\r\n]/;
const lineBreaks = /\r\n|\r|\n/g;

export function LineInput({ className, placeholder, hint, onKeyDown, onChange, onFocus, onBlur, onPointerEnter, ...props }: LineInputProps) {
  const [focused, setFocused] = useState(false);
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

  function focus(event: FocusEvent<HTMLTextAreaElement>) {
    if (hint !== undefined) setFocused(true);
    onFocus?.(event);
  }

  function blur(event: FocusEvent<HTMLTextAreaElement>) {
    if (hint !== undefined) setFocused(false);
    event.currentTarget.scrollLeft = 0;
    event.currentTarget.scrollTop = 0;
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
      dir="auto"
      rows={1}
      wrap="off"
      aria-multiline="false"
      className={cn(
        "block w-full min-w-0 resize-none overflow-x-auto overflow-y-hidden rounded-lg [scrollbar-width:none] border border-input bg-field-fill px-2.5 py-0 text-base text-ellipsis whitespace-nowrap transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-field-disabled disabled:opacity-50 aria-invalid:border-field-invalid aria-invalid:ring-3 aria-invalid:ring-field-invalid-ring md:text-sm",
        className,
      )}
      placeholder={focused && hint !== undefined ? hint : placeholder}
      onKeyDown={keyDown}
      onChange={change}
      onFocus={focus}
      onBlur={blur}
      onPointerEnter={pointerEnter}
      {...props}
    />
  );
}
