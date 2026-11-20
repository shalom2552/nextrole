import { copy, linkableTypeOf } from "@nextrole/shared";
import { loadFailure } from "../api/query-client";
import { LoadError } from "../components/LoadError";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { RecordSection } from "../components/RecordLayout";
import { useMentionedIn } from "./api";

const title = copy.records.mentions.title;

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
        <LoadError title={copy.records.mentions.loadError} error={failure} onRetry={() => void mentions.refetch()} inline />
      </RecordSection>
    );
  }
  if (rows.length === 0) return null;

  return (
    <RecordSection title={title}>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <LinkedRecordRow
            key={row.id}
            type={row.type}
            id={row.id}
            title={row.title}
            subtitle={row.via.length > 0 ? row.via.join(", ") : row.type.labels.title.one}
            note={row.subtitle ?? undefined}
          />
        ))}
      </ul>
    </RecordSection>
  );
}
