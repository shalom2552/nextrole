import { copy } from "@nextrole/shared";
import type { ChainedCommands, Editor } from "@tiptap/react";
import { useEditorState } from "@tiptap/react";
import { Bold, Italic, List, ListOrdered, type LucideIcon, Quote, Strikethrough } from "lucide-react";
import { Toggle } from "@/components/ui/toggle";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

interface Action {
  label: string;
  icon: LucideIcon;
  type: string;
  toggle: (chain: ChainedCommands) => ChainedCommands;
}

// Everything else in the schema is reached by markdown shortcuts ("# ", "```", "---").
const actions: readonly Action[] = [
  { label: copy.common.components.richText.bold, icon: Bold, type: "bold", toggle: (chain) => chain.toggleBold() },
  { label: copy.common.components.richText.italic, icon: Italic, type: "italic", toggle: (chain) => chain.toggleItalic() },
  { label: copy.common.components.richText.strikethrough, icon: Strikethrough, type: "strike", toggle: (chain) => chain.toggleStrike() },
  { label: copy.common.components.richText.bulletList, icon: List, type: "bulletList", toggle: (chain) => chain.toggleBulletList() },
  { label: copy.common.components.richText.numberedList, icon: ListOrdered, type: "orderedList", toggle: (chain) => chain.toggleOrderedList() },
  { label: copy.common.components.richText.quote, icon: Quote, type: "blockquote", toggle: (chain) => chain.toggleBlockquote() },
];

// The stock Toggle marks "on" with the hover color, which barely shows on the input's tint. Off reads muted, on reads
// bright on a stronger fill, so the active format is clear at a glance. Hover and press take every row's tints.
const pressedStyle =
  "text-muted-foreground transition-colors hover:bg-row-hover hover:text-foreground active:bg-muted aria-pressed:bg-foreground/15 aria-pressed:text-foreground data-[state=on]:bg-foreground/15 data-[state=on]:text-foreground";

export function RichTextToolbar({ editor }: { editor: Editor }) {
  const active = useEditorState({
    editor,
    selector: ({ editor }) => actions.map((action) => editor.isActive(action.type)),
  });

  return (
    <TooltipProvider>
      <div role="toolbar" aria-label={copy.common.components.richText.toolbar} className="flex gap-toolbar-gap overflow-x-auto border-b border-input p-toolbar">
        {actions.map((action, index) => (
          <Tooltip key={action.type}>
            <TooltipTrigger asChild>
              <Toggle
                aria-label={action.label}
                pressed={active[index] ?? false}
                className={pressedStyle}
                onMouseDown={(event) => event.preventDefault()}
                onPressedChange={() => action.toggle(editor.chain().focus()).run()}
              >
                <action.icon />
              </Toggle>
            </TooltipTrigger>
            <TooltipContent>{action.label}</TooltipContent>
          </Tooltip>
        ))}
      </div>
    </TooltipProvider>
  );
}
