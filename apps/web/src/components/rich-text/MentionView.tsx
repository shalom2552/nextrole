import { type EntityType, entityTitle, linkableTypeOf } from "@jobtracker/shared";
import { Link } from "@tanstack/react-router";
import { type NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { useEntityList } from "../../entities/api";
import { recordPath } from "../../entities/paths";

export function MentionView({ node }: NodeViewProps) {
  const { id, type: slug, label } = node.attrs as { id: string; type: string; label: string };
  const type = linkableTypeOf(slug);
  if (!type) return <NodeViewWrapper as="span">@{label}</NodeViewWrapper>;
  return <LiveMention type={type} id={id} label={label} />;
}

function LiveMention({ type, id, label }: { type: EntityType; id: string; label: string }) {
  const { data } = useEntityList(type);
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
      <Link to={recordPath(type, id)} className="text-primary-ink underline underline-offset-2">
        @{record ? entityTitle(type, record.values) : label}
      </Link>
    </NodeViewWrapper>
  );
}
