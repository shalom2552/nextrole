import type { ChangeEvent, ComponentProps, FocusEvent, KeyboardEvent, PointerEvent } from "react";
import { cn } from "@/lib/utils";

type LineInputProps = Omit<ComponentProps<"textarea">, "rows" | "wrap">;

// Safari ends composition before the confirming Enter's keydown, so isComposing is already false there; keyCode 229 marks it.
export function isComposing(event: KeyboardEvent): boolean {
  return event.nativeEvent.isComposing || event.keyCode === 229;
}

let measure: OffscreenCanvasRenderingContext2D | null = null;

// A textarea's scrollWidth leaves out its right padding, so it misses text cut by a few pixels; the text is measured instead.
function isCut(box: HTMLTextAreaElement): boolean {
  if (!measure && typeof OffscreenCanvas !== "undefined") measure = new OffscreenCanvas(0, 0).getContext("2d");
  if (!measure) return box.scrollWidth > box.clientWidth;
  const style = getComputedStyle(box);
  // Chrome serializes the `font` shorthand as "" when a longhand it cannot express is set.
  measure.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  return measure.measureText(box.value).width > box.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
}

const hasLineBreak = /[\r\n]/;
const lineBreaks = /\r\n|\r|\n/g;

// A one-line text box built on a textarea. Chrome on Android puts key, card and address buttons above the keyboard on
// every plain <input> and gives the page no way to opt out; it skips textareas (docs/agents/research/chrome-autofill.md).
// So this must act like an input: Enter submits, pasted line breaks become spaces, and the text stays on one line unless a stylesheet rule lets it wrap.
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

  // A textarea keeps its sideways scroll after focus leaves; an input shows the start again.
  function blur(event: FocusEvent<HTMLTextAreaElement>) {
    event.currentTarget.scrollLeft = 0;
    onBlur?.(event);
  }

  // A value cut off at its end shows in full on hover. Set on the element, not as a prop, so a title the caller passes wins.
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
