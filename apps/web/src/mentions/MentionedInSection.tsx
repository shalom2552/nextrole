import { applicationType, type EntityType, linkableTypeOf } from "@nextrole/shared";
import { loadFailure } from "../api/query-client";
import { LoadError } from "../components/LoadError";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { RecordSection } from "../components/RecordLayout";
import { useEntityList } from "../entities/api";
import { useMentionedIn } from "./api";

const title = "Mentioned in";

// Takes no room while it loads or when nothing mentions the record; a failed load shows, so it never reads as none.
export function MentionedInSection({ id }: { id: string }) {
  const mentions = useMentionedIn(id);
  const failure = loadFailure(mentions);
  const rows = (mentions.data ?? []).flatMap((row) => {
    const type = linkableTypeOf(row.type);
    return type ? [{ ...row, type }] : [];
  });
  if (failure) {
    return (
      <RecordSection title={title}>
        <LoadError title="Couldn't load mentions" error={failure} onRetry={() => void mentions.refetch()} inline />
      </RecordSection>
    );
  }
  if (rows.length === 0) return null;

  return (
    <RecordSection title={title}>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <MentionRow key={row.id} type={row.type} id={row.id} title={row.title} />
        ))}
      </ul>
    </RecordSection>
  );
}

function MentionRow({ type, id, title }: { type: EntityType; id: string; title: string }) {
  if (type.slug === applicationType.slug) return <ApplicationMention type={type} id={id} title={title} />;
  return <LinkedRecordRow type={type} id={id} title={title} subtitle={type.labels.singular} />;
}

// Two Applications at one Organization have one name, so the row adds its role, read from the list the Applications use.
function ApplicationMention({ type, id, title }: { type: EntityType; id: string; title: string }) {
  const record = useEntityList(applicationType).data?.find((candidate) => candidate.id === id);
  const role = typeof record?.values.role === "string" && record.values.role !== "" ? record.values.role : undefined;
  return <LinkedRecordRow type={type} id={id} title={title} subtitle={type.labels.singular} note={role} />;
}
