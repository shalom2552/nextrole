import {
  copy,
  entityTitle,
  type LinkDefinition,
  type LinkedFrom,
  type LinkRowOf,
  type LinkSide,
  linkSideType,
  namedByText,
  otherLinkSide,
  type EntityType,
  type Noun,
} from "@nextrole/shared";
import { PencilIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { IconButton } from "../components/IconButton";
import { InlineField } from "../components/InlineField";
import { Loaded } from "../components/LoadError";
import { RecordSection } from "../components/RecordLayout";
import { RelationPicker } from "../components/RelationPicker";
import { SettingRow } from "../components/SettingRow";
import { DialogViewBody, ResponsiveDialog, useDialogView } from "../components/ResponsiveDialog";
import { showErrorToast } from "../undo/undo";
import { OptionPicker } from "../option-lists/OptionPicker";
import { linkedSide, type NewLink, useCreateLink, useLinks, useRemoveLink, useUpdateLink } from "./api";
import { LinkedRecordRow } from "./LinkedRecordRow";

// "role": the link's role under each name. "record": the record's own subtitle under its name, then the role, for records
// whose title alone does not tell them apart (two Applications at one Organization); its sheet and Edit button take the
// record's full name.
export type LinkRowDetail = "role" | "record";

interface LinksSectionProps<Side extends string> {
  link: LinkDefinition<string, Side>;
  of: LinkedFrom<Side>;
  // What the section calls the records it lists, when not their type's name: an Application's Contacts are its People.
  noun?: Noun;
  detail?: LinkRowDetail;
  trailing?: (row: LinkRowOf<Side>) => ReactNode;
}

export function LinksSection<Side extends string>({ link, of, noun, detail = "role", trailing }: LinksSectionProps<Side>) {
  const [side, id] = linkedSide(of);
  const otherSide = otherLinkSide(link, side);
  const type = linkSideType(link, otherSide);
  const names = noun ?? type.labels;
  const links = useLinks(link, of);
  const create = useCreateLink(link);
  const [editingId, setEditingId] = useState<string | null>(null);
  const rows = links.data ?? [];
  const editing = rows.find((row) => row.id === editingId);

  function add(picked: LinkSide, name: string) {
    create.mutate({ [side]: { id }, [otherSide]: picked } as NewLink<Side>, {
      onSuccess: ({ data }) => setEditingId(data.id),
      onError: (error) => showErrorToast(error, copy.records.links.linkError(name)),
    });
  }

  const addLabel = copy.records.links.add(names);
  return (
    <RecordSection
      title={names.title.many}
      control={
        <RelationPicker
          types={[type]}
          exclude={rows.map((row) => row.other.id)}
          label={addLabel}
          onPick={(hit) => add({ id: hit.record.id }, entityTitle(type, hit.record))}
          onCreate={namedByText(type) ? (name) => add({ name }, name) : undefined}
          // Until the links load, the picker cannot leave out the records already linked.
          trigger={<IconButton label={addLabel} icon={PlusIcon} size="icon-sm" data-edge="end" disabled={!links.data} />}
        />
      }
    >
      <Loaded
        query={links}
        title={copy.common.loadError(names.title.many)}
        inline
        loading={<Skeleton role="status" aria-label={copy.common.loadingLabel} className="h-loading-row w-full" />}
      >
        {() =>
          rows.length > 0 && (
            <ul className="flex flex-col">
              {rows.map((row) => (
                <LinkedRow key={row.id} type={type} row={row} detail={detail} trailing={trailing?.(row as LinkRowOf<Side>)} onEdit={() => setEditingId(row.id)} />
              ))}
            </ul>
          )
        }
      </Loaded>
      <ResponsiveDialog open={editing !== undefined} onOpenChange={(open) => !open && setEditingId(null)} title={editing?.other.oneLine ?? ""} description={link.description}>
        {editing && <EditLinkView link={link} row={editing} />}
      </ResponsiveDialog>
    </RecordSection>
  );
}

interface LinkedRowProps {
  trailing?: ReactNode;
  type: EntityType;
  row: LinkRowOf;
  detail: LinkRowDetail;
  onEdit: () => void;
}

function LinkedRow({ type, row, detail, trailing, onEdit }: LinkedRowProps) {
  const role = row.role?.name;
  return (
    <LinkedRecordRow
      type={type}
      id={row.other.id}
      title={row.other.title}
      subtitle={detail === "record" ? (row.other.subtitle ?? undefined) : role}
      note={detail === "record" ? role : undefined}
      trailing={trailing}
      actions={
        <IconButton
          label={copy.records.links.edit(row.other.oneLine)}
          tooltip={copy.common.edit}
          icon={PencilIcon}
          size="icon-sm"
          data-edge="end"
          className="row-idle:unseen row-rest:opacity-idle"
          onClick={onEdit}
        />
      }
    />
  );
}

function EditLinkView({ link, row }: { link: LinkDefinition; row: LinkRowOf }) {
  const update = useUpdateLink(link);
  const remove = useRemoveLink(link, row.other.oneLine);
  const view = useDialogView();
  const id = `link-${row.id}-role`;
  const list = link.roleList;

  async function saveRole(roleId: string | null) {
    await update.mutateAsync({ id: row.id, patch: { roleId } });
    return null;
  }

  function unlink() {
    remove.mutate(row.id);
    view.close();
  }

  return (
    <DialogViewBody
      footer={
        <Button type="button" variant="destructive" onClick={unlink}>
          {copy.common.remove}
        </Button>
      }
    >
      {/* A setting row, as the Stage history entry sheet's, so the panel's sheets read alike. */}
      <SettingRow label={list.labels.title.one} htmlFor={id}>
        <InlineField id={id} value={row.role?.id ?? null} saveOn="change" onSave={saveRole}>
          {(field) => (
            <OptionPicker
              definition={list}
              id={field.id}
              label={list.labels.title.one}
              describedBy={field.describedBy}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        </InlineField>
      </SettingRow>
    </DialogViewBody>
  );
}
