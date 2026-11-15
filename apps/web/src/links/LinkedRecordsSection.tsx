import {
  type ContactOrganizationLinkRow,
  contactType,
  type EntityType,
  type LinkSide,
  organizationType,
  rolesList,
} from "@jobtracker/shared";
import { PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { InlineField } from "../components/InlineField";
import { RelationPicker } from "../components/RelationPicker";
import { DialogViewBody, ResponsiveDialog, useDialogView } from "../components/ResponsiveDialog";
import { RecordSection, RecordSectionEmpty } from "../components/RecordLayout";
import { OptionPicker } from "../option-lists/OptionPicker";
import {
  type LinksOf,
  useContactOrganizationLinks,
  useCreateContactOrganizationLink,
  useRemoveContactOrganizationLink,
  useUpdateContactOrganizationLink,
} from "./api";
import { LinkedRecordRow } from "./LinkedRecordRow";
import { IconButton } from "../components/IconButton";
import { LoadError } from "../components/LoadError";
import { Skeleton } from "@/components/ui/skeleton";

const otherType = (of: LinksOf): EntityType => ("contact" in of ? organizationType : contactType);

export function LinkedRecordsSection({ of }: { of: LinksOf }) {
  const type = otherType(of);
  const title = type.labels.plural;
  const links = useContactOrganizationLinks(of);
  const create = useCreateContactOrganizationLink();
  const [editingId, setEditingId] = useState<string | null>(null);
  const rows = links.data ?? [];
  const editing = rows.find((row) => row.id === editingId);

  function link(picked: LinkSide) {
    const sides =
      "contact" in of ? { contact: { id: of.contact }, organization: picked } : { contact: picked, organization: { id: of.organization } };
    create.mutate(sides);
  }

  const singular = type.labels.singular.toLowerCase();
  return (
    <RecordSection
      title={title}
      control={
        <RelationPicker
          types={[type]}
          exclude={rows.map((row) => row.other.id)}
          label={`Add ${singular}`}
          onPick={(hit) => link({ id: hit.record.id })}
          onCreate={(name) => link({ name })}
          // Until the links load, the picker cannot leave out the records already linked.
          trigger={<IconButton label={`Add ${singular}`} icon={PlusIcon} size="icon-sm" disabled={!links.data} />}
        />
      }
    >
      {links.isPending && <Skeleton role="status" aria-label="Loading" className="h-loading-row w-full" />}
      {links.isError && !links.data && (
        <LoadError inline title={`Couldn't load ${title.toLowerCase()}`} error={links.error} onRetry={() => void links.refetch()} />
      )}
      {links.data && rows.length === 0 && <RecordSectionEmpty>No {title.toLowerCase()} yet.</RecordSectionEmpty>}
      {rows.length > 0 && (
        <ul className="flex flex-col">
          {rows.map((row) => (
            <LinkedRow key={row.id} type={type} row={row} onEdit={() => setEditingId(row.id)} />
          ))}
        </ul>
      )}
      <ResponsiveDialog open={editing !== undefined} onOpenChange={(open) => !open && setEditingId(null)} title={editing?.other.title ?? ""}>
        {editing && <EditLinkView row={editing} />}
      </ResponsiveDialog>
    </RecordSection>
  );
}

function LinkedRow({ type, row, onEdit }: { type: EntityType; row: ContactOrganizationLinkRow; onEdit: () => void }) {
  return (
    <LinkedRecordRow
      type={type}
      id={row.other.id}
      title={row.other.title}
      subtitle={row.role?.name}
      actions={
        <IconButton
          label={`Edit ${row.other.title}`}
          tooltip="Edit"
          icon={PencilIcon}
          size="icon-sm"
          className="row-idle:invisible row-rest:opacity-idle"
          onClick={onEdit}
        />
      }
    />
  );
}

function EditLinkView({ row }: { row: ContactOrganizationLinkRow }) {
  const update = useUpdateContactOrganizationLink();
  const remove = useRemoveContactOrganizationLink();
  const view = useDialogView();
  const id = `link-${row.id}-role`;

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
          Remove
        </Button>
      }
    >
      <Field className="gap-label">
        <FieldLabel htmlFor={id} className="text-field-label text-faint">
          {rolesList.labels.singular}
        </FieldLabel>
        <InlineField id={id} value={row.role?.id ?? null} saveOn="change" onSave={saveRole}>
          {(field) => (
            <OptionPicker
              definition={rolesList}
              id={field.id}
              label={rolesList.labels.singular}
              describedBy={field.describedBy}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        </InlineField>
      </Field>
    </DialogViewBody>
  );
}
