import { copy, type EntityRecord, type EntityType, type FieldErrors, isArchived, linkRuleErrors, type RecordIdentity } from "@nextrole/shared";
import { Link, useParams } from "@tanstack/react-router";
import { FileQuestionIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type QueryKey, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useMemo, useState } from "react";
import { ApiError } from "../api/client";
import type { Action } from "../components/Actions";
import { EmptyState } from "../components/EmptyState";
import { Page } from "../components/Page";
import { bothLoaded, isGone, loadFailure } from "../api/query-client";
import { mentionedInQuery } from "../mentions/api";
import { MentionedInSection } from "../mentions/MentionedInSection";
import { fieldsPagePath } from "../option-lists/paths";
import { useResolvedType } from "../custom-fields/api";
import { useEntity, useEntityReadSincePageOpened } from "./api";
import { type SaveField, useSaveEntityField } from "./EntityInlineField";
import { type ActionLook, type ComputedControls, EntityRecordSkeleton, EntityRecordView } from "./EntityRecordView";
import { listParent } from "./paths";
import { ArchivedBanner } from "./ArchivedBanner";
import { useArchiveEntityAction } from "./use-archive-entity-action";
import { useDeleteEntityAction } from "./use-delete-entity-action";
import { useDuplicateEntityAction } from "./use-duplicate-entity-action";
import { useRecordIdentity } from "./use-record-identity";
import { useRefetchWhenDue } from "./use-refetch-when-due";
import { LoadError } from "../components/LoadError";

export type Related = (record: EntityRecord) => ReactNode;

export interface SectionRead {
  queryKey: QueryKey;
  queryFn: () => Promise<unknown>;
  staleTime: number;
  refetchOnReconnect: "always";
}

interface EntityDetailPageProps {
  type: EntityType;
  icon: LucideIcon;
  action?: Related;
  actionLook?: ActionLook;
  caption?: Related;
  cards?: Related;
  related?: Related;
  controls?: (record: EntityRecord) => ComputedControls;
  useMenu?: (record: EntityRecord) => readonly Action[];
  reads?: (id: string) => readonly SectionRead[];
}

const noMenu = (): readonly Action[] => [];

export function EntityDetailPage({ type: builtIn, icon, action, actionLook = "labeled", caption, cards, related, controls, useMenu, reads }: EntityDetailPageProps) {
  const { type, fields } = useResolvedType(builtIn);
  const { id } = useParams({ strict: false }) as { id: string };
  const query = useEntity(type, id);
  usePrefetch(id, builtIn.capabilities.linkable, reads);
  const current = useEntityReadSincePageOpened(type, id);
  const entity = bothLoaded(query, fields);
  const failure = loadFailure(entity);
  const record = entity.data;
  const identify = useRecordIdentity();
  const shown = useMemo(() => query.data && [query.data], [query.data]);
  useRefetchWhenDue(shown, query.refetch);

  if (failure) {
    return (
      <Page title={isGone(failure) ? copy.records.page.notFoundTitle : type.labels.title.one} documentTitle={[missingTitle(type, failure)]} layout="record" parent={listParent(type)}>
        <RecordMissing type={type} error={failure} retry={() => void entity.refetch()} />
      </Page>
    );
  }
  if (!record || !identify) return <EntityRecordSkeleton type={type} icon={icon} saved menu action={action && actionLook} caption={caption !== undefined} cards={cards !== undefined} />;

  const identity = identify(type, record);
  return (
    <RecordPage
      key={record.id}
      type={type}
      icon={icon}
      record={record}
      identity={identity}
      current={current}
      action={action}
      caption={caption}
      cards={cards}
      related={related}
      controls={controls}
      useMenu={useMenu ?? noMenu}
    />
  );
}

function usePrefetch(id: string, linkable: boolean, reads: ((id: string) => readonly SectionRead[]) | undefined) {
  const queryClient = useQueryClient();
  useEffect(() => {
    const all = [...(reads?.(id) ?? []), ...(linkable ? [mentionedInQuery(id)] : [])];
    for (const read of all) void queryClient.prefetchQuery(read);
  }, [queryClient, id, linkable, reads]);
}

function missingTitle(type: EntityType, error: Error) {
  return isGone(error) ? copy.records.page.notFound(type.labels) : copy.common.loadError(type.labels.title.one);
}

function RecordMissing({ type, error, retry }: { type: EntityType; error: Error; retry: () => void }) {
  if (isGone(error)) {
    return (
      <EmptyState icon={FileQuestionIcon} title={copy.records.page.notFound(type.labels)} description={copy.records.page.notFoundBody}>
        <Button variant="outline" asChild>
          <Link to={listParent(type).to}>{copy.records.page.backTo(listParent(type).label)}</Link>
        </Button>
      </EmptyState>
    );
  }
  return <LoadError title={copy.common.loadError(type.labels.title.one)} error={error} onRetry={retry} />;
}

interface RecordPageProps {
  type: EntityType;
  icon: LucideIcon;
  record: EntityRecord;
  identity: RecordIdentity;
  current: boolean;
  action?: Related;
  caption?: Related;
  cards?: Related;
  related?: Related;
  controls?: (record: EntityRecord) => ComputedControls;
  useMenu: (record: EntityRecord) => readonly Action[];
}

function RecordPage({ type, icon, record, identity: { title, oneLine }, current, action, caption, cards, related, controls, useMenu }: RecordPageProps) {
  const own = useMenu(record);
  const remove = useDeleteEntityAction(type, record, oneLine);
  const duplicate = useDuplicateEntityAction(type, record, oneLine);
  const archive = useArchiveEntityAction(type, record, oneLine);
  const { save, errors } = useLinkRuleRefusals(type, record, useSaveEntityField(type, record.id));

  return (
    <EntityRecordView
      type={type}
      icon={icon}
      title={title}
      documentTitle={[oneLine, type.labels.title.many]}
      values={record.values}
      menu={[...own, ...(duplicate ? [{ ...duplicate, inMenu: true }] : []), { ...archive.action, inMenu: true }, { ...remove.action, inMenu: true }]}
      banner={isArchived(record) && <ArchivedBanner at={record.archivedAt} busy={archive.restoring} onRestore={archive.restore} />}
      fieldsPath={fieldsPagePath(type.slug)}
      headerAction={action?.(record)}
      notesCaption={caption?.(record)}
      onSave={save}
      errors={errors}
      recordId={record.id}
      current={current}
      relatedRecords={record.related}
      controls={controls?.(record)}
      related={
        <>
          {related?.(record)}
          {type.capabilities.linkable && <MentionedInSection id={record.id} />}
        </>
      }
    >
      {cards?.(record)}
      {remove.confirm}
    </EntityRecordView>
  );
}

function useLinkRuleRefusals(type: EntityType, record: EntityRecord, saveField: SaveField): { save: SaveField; errors: FieldErrors } {
  const [refused, setRefused] = useState<readonly string[]>([]);
  const ruleKeys: readonly string[] = type.atLeastOne?.keys ?? [];
  const stillApplies = (key: string) => linkRuleErrors(type, { ...record.values, [key]: [] }, { [key]: [] })[key];
  const applying = refused.filter(stillApplies);
  if (applying.length !== refused.length) setRefused(applying);

  const save: SaveField = async (field, value) => {
    if (!ruleKeys.includes(field.key)) return saveField(field, value);
    try {
      const refusal = await saveField(field, value);
      if (refusal === null) setRefused((keys) => keys.filter((key) => key !== field.key));
      return refusal;
    } catch (error) {
      if (error instanceof ApiError && error.errors?.[field.key]) setRefused((keys) => (keys.includes(field.key) ? keys : [...keys, field.key]));
      throw error;
    }
  };
  const errors = Object.fromEntries(applying.flatMap((key) => [[key, stillApplies(key) as string]]));
  return { save, errors };
}
