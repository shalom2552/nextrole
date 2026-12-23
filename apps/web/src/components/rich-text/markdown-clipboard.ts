import { markdownToRichText, type RichTextDoc, richTextToMarkdown } from "@nextrole/shared";
import { Extension, type JSONContent } from "@tiptap/core";
import { Slice } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

const markdownPattern =
  /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s(\[[ xX]\]\s)?|\d+\.\s|>\s|```|(?:---+|___+|\*\*\*+)\s*$)|(\*\*|__|~~|`)[^`\n]+\4|\[[^\]\n]+\]\([^)\n]+\)|(^|[^\w*])\*[^*\n]+\*(?!\*)|(^|[^\w_])_[^_\n]+_(?!_)/m;

function enclosingListType(view: EditorView): "orderedList" | "bulletList" {
  const { $from } = view.state.selection;
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const name = $from.node(depth).type.name;
    if (name === "orderedList" || name === "bulletList") return name;
  }
  return "bulletList";
}

function sliceToDoc(slice: Slice, view: EditorView): RichTextDoc | null {
  if (slice.size === 0) return null;
  const nodes = (slice.content.toJSON() ?? []) as JSONContent[];
  if (nodes.length === 0) return null;
  const first = slice.content.firstChild;
  if (first?.isInline) {
    return { type: "doc", content: [{ type: "paragraph", content: nodes }] };
  }
  if (nodes.every((node) => node.type === "taskItem")) {
    return { type: "doc", content: [{ type: "taskList", content: nodes }] };
  }
  if (nodes.every((node) => node.type === "listItem")) {
    return { type: "doc", content: [{ type: enclosingListType(view), content: nodes }] };
  }
  return { type: "doc", content: nodes };
}

export const markdownClipboard = Extension.create({
  name: "markdownClipboard",
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        clipboardTextSerializer: (slice, view) => richTextToMarkdown(sliceToDoc(slice, view)),
        handlePaste: (view, event) => {
          const data = event.clipboardData;
          if (!data) return false;
          const explicit = data.getData("text/markdown");
          if (!explicit && data.getData("text/html").trim() !== "") return false;
          const text = explicit || data.getData("text/plain");
          if (!text || (!explicit && !markdownPattern.test(text))) return false;
          const doc = markdownToRichText(text);
          if (!doc) return false;
          const node = view.state.schema.nodeFromJSON(doc);
          const slice = node.childCount === 1 && node.firstChild?.type.name === "paragraph" ? new Slice(node.firstChild.content, 0, 0) : new Slice(node.content, 0, 0);
          view.dispatch(view.state.tr.replaceSelection(slice).scrollIntoView());
          return true;
        },
      },
    }),
  ],
});
