import { Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export const directed = new Set(["paragraph", "heading", "listItem", "taskItem", "blockquote"]);
export const holders = new Set(["listItem", "taskItem", "blockquote"]);

function directions(doc: Node): DecorationSet {
  const marks: Decoration[] = [];
  doc.descendants((node, at, parent) => {
    if (directed.has(node.type.name) && !holders.has(parent?.type.name ?? "")) marks.push(Decoration.node(at, at + node.nodeSize, { dir: "auto" }));
  });
  return DecorationSet.create(doc, marks);
}

export const autoDirection = Extension.create({
  name: "autoDirection",
  addProseMirrorPlugins: () => [
    new Plugin<DecorationSet>({
      state: {
        init: (_, { doc }) => directions(doc),
        apply: (tr, set) => (tr.docChanged ? directions(tr.doc) : set),
      },
      props: {
        decorations(state) {
          return this.getState(state);
        },
      },
    }),
  ],
});
