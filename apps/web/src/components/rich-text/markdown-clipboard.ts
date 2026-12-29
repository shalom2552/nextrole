import type { RichTextDoc } from "@nextrole/shared";
import { markdownToRichText, richTextToMarkdown } from "@nextrole/shared/markdown";
import { Extension, type JSONContent } from "@tiptap/core";
import { Fragment, type Node, type ResolvedPos, Slice } from "@tiptap/pm/model";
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

function onlyBlock(content: Fragment): Node | null {
  const node = content.childCount === 1 ? content.firstChild : null;
  return !node || node.isTextblock ? node : onlyBlock(node.content);
}

const readsAsWritten = (node: Node) => node.marks.every((mark) => mark.type.name === "link" && mark.attrs.href === node.text);

function plainLine(slice: Slice): string | null {
  const block = onlyBlock(slice.content);
  if (!block) return null;
  if (!block.type.spec.code && !block.children.every(readsAsWritten)) return null;
  return block.textBetween(0, block.content.size, "\n", (node) => (node.type.name === "mention" ? `@${node.attrs.label}` : "\n"));
}

function paragraphs(text: string, $context: ResolvedPos): Slice {
  const { schema } = $context.doc.type;
  const lines = text.split(/(?:\r\n?|\n)+/).map((line) => schema.node("paragraph", null, line === "" ? [] : [schema.text(line, $context.marks())]));
  return new Slice(Fragment.from(lines), 0, 0);
}

const markdownSlice = (doc: RichTextDoc, { schema }: Node["type"]) => new Slice(schema.nodeFromJSON(doc).content, 0, 0);

export const markdownClipboard = Extension.create({
  name: "markdownClipboard",
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        clipboardTextSerializer: (slice, view) => plainLine(slice) ?? richTextToMarkdown(sliceToDoc(slice, view)),
        handlePaste: (view, event) => {
          const { selection, tr, doc } = view.state;
          const pasted = event.clipboardData?.getData("text/markdown");
          const parsed = pasted && !selection.$from.parent.type.spec.code ? markdownToRichText(pasted) : null;
          if (!parsed) return false;
          const { content } = markdownSlice(parsed, doc.type);
          view.dispatch(tr.replaceSelection(Slice.maxOpen(content)).scrollIntoView());
          return true;
        },
        clipboardTextParser: (text, $context, plain) => {
          const doc = !plain && markdownPattern.test(text) ? markdownToRichText(text) : null;
          return doc ? markdownSlice(doc, $context.doc.type) : paragraphs(text, $context);
        },
      },
    }),
  ],
});
