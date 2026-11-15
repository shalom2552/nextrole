import { linkableTypeOf } from "@jobtracker/shared";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { RecordSection } from "../components/RecordLayout";
import { useMentionedIn } from "./api";

export function MentionedInSection({ id }: { id: string }) {
  const rows = (useMentionedIn(id).data ?? []).flatMap((row) => {
    const type = linkableTypeOf(row.type);
    return type ? [{ ...row, type }] : [];
  });
  if (rows.length === 0) return null;

  return (
    <RecordSection title="Mentioned in">
      <ul className="flex flex-col">
        {rows.map((row) => (
          <LinkedRecordRow key={row.id} type={row.type} id={row.id} title={row.title} subtitle={row.type.labels.singular} />
        ))}
      </ul>
    </RecordSection>
  );
}
