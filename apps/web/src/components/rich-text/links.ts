import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import type { EditorView } from "@tiptap/pm/view";

function linkAt(view: EditorView, target: EventTarget | null): HTMLAnchorElement | null {
  const link = target instanceof Element ? target.closest('a[href]:not([href=""])') : null;
  if (!(link instanceof HTMLAnchorElement) || !view.dom.contains(link) || link.closest("[data-node-view-wrapper]")) return null;
  return link;
}

const opens = (view: EditorView, event: MouseEvent) => event.button === 0 && (!view.hasFocus() || event.ctrlKey || event.metaKey);

const schemed = /^[a-z][a-z\d+.-]*:/i;
const relative = /^[/#?.]/;
const email = /^[^/?#@\s]+@[^/?#@\s]+$/;

function fullHref(href: unknown): string | null {
  if (typeof href !== "string" || href === "" || schemed.test(href) || relative.test(href)) return null;
  return email.test(href) ? `mailto:${href}` : `https://${href}`;
}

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
          const href = mark ? fullHref(mark.attrs.href) : null;
          if (mark && href) tr.addMark(pos, pos + node.nodeSize, type.create({ ...mark.attrs, href }));
        });
        return tr.docChanged ? tr : null;
      },
    }),
  ],
});
