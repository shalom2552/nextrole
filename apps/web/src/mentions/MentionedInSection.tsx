import { copy, type EntityType, entityTypeOf, isCalendarDay, readDate, subtitleFieldOf } from "@nextrole/shared";
import { dateText } from "../entities/fields/cells";
import { loadFailure } from "../api/query-client";
import { LoadError } from "../components/LoadError";
import { LinkedRecordRow } from "../links/LinkedRecordRow";
import { RecordSection } from "../components/RecordLayout";
import { useToday } from "../hooks/use-today";
import { useMentionedIn } from "./api";

const title = copy.records.mentions.title;

function noteOf(type: EntityType, subtitle: string | null | undefined, today: string): string | undefined {
  const field = subtitleFieldOf(type);
  if (!subtitle) return undefined;
  if (field?.kind === "reminder") return readDate(subtitle, today, { time: !isCalendarDay(subtitle) });
  return field?.kind === "date" ? (dateText(field, subtitle, today) ?? undefined) : subtitle;
}

export function MentionedInSection({ id }: { id: string }) {
  const mentions = useMentionedIn(id);
  const today = useToday();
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
    <RecordSection title={title} count={rows.length}>
      <ul className="flex flex-col">
        {rows.map((row) => (
          <LinkedRecordRow
            key={row.id}
            type={row.type}
            id={row.id}
            title={row.title}
            archived={row.archived}
            subtitle={row.via.length > 0 ? row.via.join(", ") : row.type.labels.title.one}
            note={noteOf(row.type, row.subtitle, today)}
          />
        ))}
      </ul>
    </RecordSection>
  );
}
