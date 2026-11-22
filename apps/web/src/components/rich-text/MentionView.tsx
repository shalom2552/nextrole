import { type EntityType, linkableTypeOf } from "@nextrole/shared";
import { Link } from "@tanstack/react-router";
import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { useEntityList } from "../../entities/api";
import { recordPath } from "../../entities/paths";
import { useRecordIdentity } from "../../entities/use-record-identity";

export function MentionView({ node, editor }: NodeViewProps) {
  const { id, type: slug, label } = node.attrs as { id: string; type: string; label: string };
  const type = linkableTypeOf(slug);
  if (!type) return <NodeViewWrapper as="span">@{label}</NodeViewWrapper>;
  return <LiveMention type={type} id={id} label={label} editable={editor.isEditable} />;
}

function LiveMention({ type, id, label, editable }: { type: EntityType; id: string; label: string; editable: boolean }) {
  const { data } = useEntityList(type);
  const identify = useRecordIdentity();
  const record = data?.find((candidate) => candidate.id === id);
  if (data && !record) {
    return (
      <NodeViewWrapper as="span" className="text-muted-foreground">
        @{label}
      </NodeViewWrapper>
    );
  }
  return (
    <NodeViewWrapper as="span">
      <Link to={recordPath(type, id)} tabIndex={editable ? -1 : undefined} className="text-primary-ink underline underline-offset-2">
        @{record && identify ? identify(type, record).oneLine : label}
      </Link>
    </NodeViewWrapper>
  );
}
