import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

function linkAt(view: EditorView, target: EventTarget | null): HTMLAnchorElement | null {
  const link = target instanceof Element ? target.closest("a[href]") : null;
  if (!(link instanceof HTMLAnchorElement) || !view.dom.contains(link) || link.closest("[data-node-view-wrapper]")) return null;
  return link;
}

const opens = (view: EditorView, event: MouseEvent) => event.button === 0 && (!view.hasFocus() || event.ctrlKey || event.metaKey);

const bareHref = (href: unknown): href is string => typeof href === "string" && href !== "" && !/^([a-z][a-z\d+.-]*:|[/#?.])/i.test(href);

export const links = Extension.create({
  name: "links",
  addProseMirrorPlugins: () => [
    new Plugin({
      props: {
        handleDOMEvents: {
          mousedown: (view, event) => {
            if (!linkAt(view, event.target) || !opens(view, event)) return false;
            event.preventDefault();
            return true;
          },
          click: (view, event) => {
            const link = linkAt(view, event.target);
            if (!link || !opens(view, event)) return false;
            event.preventDefault();
            window.open(link.href, "_blank", "noopener,noreferrer");
            return true;
          },
        },
      },
      appendTransaction: (transactions, _, state) => {
        if (!transactions.some((transaction) => transaction.docChanged)) return null;
        const type = state.schema.marks.link;
        if (!type) return null;
        const tr = state.tr;
        state.doc.descendants((node, pos) => {
          const mark = node.isText ? type.isInSet(node.marks) : undefined;
          if (mark && bareHref(mark.attrs.href)) tr.addMark(pos, pos + node.nodeSize, type.create({ ...mark.attrs, href: `https://${mark.attrs.href}` }));
        });
        return tr.docChanged ? tr : null;
      },
    }),
  ],
});
