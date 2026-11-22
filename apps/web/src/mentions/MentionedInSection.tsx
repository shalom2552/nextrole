import { copy, type EntityType, entityTypeOf, subtitleFieldOf } from "@nextrole/shared";
import { formatDay, formatInstant } from "../entities/fields/day";
import { loadFailure } from "../api/query-client";
import { LoadError } from "../components/LoadError";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { RecordSection } from "../components/RecordLayout";
import { useMentionedIn } from "./api";

const title = copy.records.mentions.title;

function noteOf(type: EntityType, subtitle: string | null | undefined): string | undefined {
  const field = subtitleFieldOf(type);
  if (!subtitle) return undefined;
  if (field?.kind === "date") return field.time ? formatInstant(subtitle) : formatDay(subtitle);
  return subtitle;
}

export function MentionedInSection({ id }: { id: string }) {
  const mentions = useMentionedIn(id);
  const failure = loadFailure(mentions);
  const rows = (mentions.data ?? []).flatMap((row) => {
    const type = entityTypeOf(row.type);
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
            note={noteOf(row.type, row.subtitle)}
          />
        ))}
      </ul>
    </RecordSection>
  );
}
