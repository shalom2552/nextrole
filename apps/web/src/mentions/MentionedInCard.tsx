import { linkableTypeOf } from "@jobtracker/shared";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { TitledCard } from "../components/TitledCard";
import { useMentionedIn } from "./api";

export function MentionedInCard({ id }: { id: string }) {
  const rows = (useMentionedIn(id).data ?? []).flatMap((row) => {
    const type = linkableTypeOf(row.type);
    return type ? [{ ...row, type }] : [];
  });
  if (rows.length === 0) return null;

  return (
    <TitledCard title="Mentioned in" level={2} count={rows.length} flush>
      <ul className="divide-y">
        {rows.map((row) => (
          <LinkedRecordRow key={row.id} type={row.type} id={row.id} title={row.title} subtitle={row.type.labels.singular} />
        ))}
      </ul>
    </TitledCard>
  );
}
