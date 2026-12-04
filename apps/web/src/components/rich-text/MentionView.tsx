import { linkableTypeOf } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { recordPath } from "../../entities/paths";

export function MentionView({ node, editor }: NodeViewProps) {
  const { id, type: slug, label, gone } = node.attrs as { id: string; type: string; label: string; gone: boolean };
  const type = linkableTypeOf(slug);
  if (!type) return <NodeViewWrapper as="span">@{label}</NodeViewWrapper>;
  if (gone) {
    return (
      <NodeViewWrapper as="span" data-gone="">
        @{label}
      </NodeViewWrapper>
    );
  }
  return (
    <NodeViewWrapper as="span">
      <Link to={recordPath(type, id)} tabIndex={editor.isEditable ? -1 : undefined}>
        @{label}
      </Link>
    </NodeViewWrapper>
  );
}
