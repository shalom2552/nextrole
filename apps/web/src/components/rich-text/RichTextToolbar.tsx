import { copy } from "@nextrole/shared";
import type { Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { useRef } from "react";
import { Bold, Heading, Heading1, Heading2, Heading3, Italic, List, ListOrdered, type LucideIcon, Minus, Quote, Strikethrough } from "lucide-react";
import { Toggle, toggleVariants } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { useScrollEdges, useSidewaysWheel } from "../scroll-edges";

interface Action {
  label: string;
  icon: LucideIcon;
  levelIcons?: readonly LucideIcon[];
  active?: (editor: Editor) => number;
  run: (editor: Editor) => void;
}

const toggled = (type: string, toggle: (editor: Editor) => void): Pick<Action, "active" | "run"> => ({
  active: (editor) => Number(editor.isActive(type)),
  run: toggle,
});

const headingLevels = [1, 2, 3] as const;

const headingLevel = (editor: Editor): number => (editor.isActive("heading") ? Math.min(Number(editor.getAttributes("heading").level), headingLevels.length) : 0);

function nextHeading(editor: Editor) {
  const next = headingLevels[headingLevel(editor)];
  if (next) editor.chain().focus().setHeading({ level: next }).run();
  else editor.chain().focus().setParagraph().run();
}

const actions: readonly Action[] = [
  { label: copy.common.components.richText.heading, icon: Heading, levelIcons: [Heading, Heading1, Heading2, Heading3], active: headingLevel, run: nextHeading },
  { label: copy.common.components.richText.bold, icon: Bold, ...toggled("bold", (editor) => editor.chain().focus().toggleBold().run()) },
  { label: copy.common.components.richText.italic, icon: Italic, ...toggled("italic", (editor) => editor.chain().focus().toggleItalic().run()) },
  { label: copy.common.components.richText.strikethrough, icon: Strikethrough, ...toggled("strike", (editor) => editor.chain().focus().toggleStrike().run()) },
  { label: copy.common.components.richText.bulletList, icon: List, ...toggled("bulletList", (editor) => editor.chain().focus().toggleBulletList().run()) },
  { label: copy.common.components.richText.numberedList, icon: ListOrdered, ...toggled("orderedList", (editor) => editor.chain().focus().toggleOrderedList().run()) },
  { label: copy.common.components.richText.quote, icon: Quote, ...toggled("blockquote", (editor) => editor.chain().focus().toggleBlockquote().run()) },
  { label: copy.common.components.richText.divider, icon: Minus, run: (editor) => editor.chain().focus().setHorizontalRule().run() },
];

const pressedStyle =
  "text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground active:bg-muted aria-pressed:bg-foreground/15 aria-pressed:text-foreground data-[state=on]:bg-foreground/15 data-[state=on]:text-foreground";

export function RichTextToolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => actions.map((action) => action.active?.(editor) ?? 0),
  });
  const row = useRef<HTMLDivElement>(null);
  const { more, measure } = useScrollEdges(row);
  useSidewaysWheel(row);

  return (
    <TooltipProvider>
      <div
        ref={row}
        role="toolbar"
        aria-label={copy.common.components.richText.toolbar}
        data-more={more}
        onScroll={measure}
        onMouseDown={(event) => event.preventDefault()}
        className="edge-fade flex gap-toolbar-gap overflow-x-auto overflow-y-hidden border-b border-input p-toolbar [scrollbar-width:none]"
      >
        {actions.map((action, index) => {
          const level = active[index] ?? 0;
          const Icon = action.levelIcons?.[level] ?? action.icon;
          return (
            <Tooltip key={action.label}>
              <TooltipTrigger asChild>
                {action.active ? (
                  <Toggle aria-label={action.label} pressed={level > 0} className={pressedStyle} onMouseDown={(event) => event.preventDefault()} onPressedChange={() => action.run(editor)}>
                    <Icon />
                  </Toggle>
                ) : (
                  <button type="button" aria-label={action.label} className={cn(toggleVariants(), pressedStyle)} onMouseDown={(event) => event.preventDefault()} onClick={() => action.run(editor)}>
                    <Icon />
                  </button>
                )}
              </TooltipTrigger>
              <TooltipContent>{action.label}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </TooltipProvider>
  );
}
