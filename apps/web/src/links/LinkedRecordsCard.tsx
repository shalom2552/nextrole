import {
  type ContactOrganizationLinkRow,
  contactType,
  type EntityType,
  type LinkSide,
  organizationType,
  rolesList,
} from "@jobtracker/shared";
import { Link } from "@tanstack/react-router";
import { PencilIcon, PlusIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Actions } from "../components/Actions";
import { InlineField } from "../components/InlineField";
import { RelationPicker } from "../components/RelationPicker";
import { DialogViewBody, ResponsiveDialog, useDialogView } from "../components/ResponsiveDialog";
import { TitledCard } from "../components/TitledCard";
import { EntityAvatar } from "../entities/look";
import { recordPath } from "../entities/paths";
import { OptionPicker } from "../option-lists/OptionPicker";
import {
  type LinksOf,
  useContactOrganizationLinks,
  useCreateContactOrganizationLink,
  useRemoveContactOrganizationLink,
  useUpdateContactOrganizationLink,
} from "./api";

const otherType = (of: LinksOf): EntityType => ("contact" in of ? organizationType : contactType);

export function LinkedRecordsCard({ of }: { of: LinksOf }) {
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
    create.mutate(sides, { onError: (error) => toast.error(error.message) });
  }

  const singular = type.labels.singular.toLowerCase();
  return (
    <TitledCard
      title={title}
      level={2}
      count={links.data ? rows.length : undefined}
      flush
      control={
        <RelationPicker
          types={[type]}
          exclude={rows.map((row) => row.other.id)}
          label={`Add ${singular}`}
          onPick={(hit) => link({ id: hit.record.id })}
          onCreate={(name) => link({ name })}
          trigger={
            <Button variant="outline" size="sm" className="border-dashed text-muted-foreground">
              <PlusIcon />
              Add
            </Button>
          }
        />
      }
    >
      {links.data && rows.length === 0 && <p className="px-card py-linked-row-y text-body text-muted-foreground">No {title.toLowerCase()} yet.</p>}
      {rows.length > 0 && (
        <ul className="divide-y">
          {rows.map((row) => (
            <LinkedRow key={row.id} type={type} row={row} onEdit={() => setEditingId(row.id)} />
          ))}
        </ul>
      )}
      <ResponsiveDialog open={editing !== undefined} onOpenChange={(open) => !open && setEditingId(null)} title={editing?.other.title ?? ""}>
        {editing && <EditLinkView row={editing} />}
      </ResponsiveDialog>
    </TitledCard>
  );
}

function LinkedRow({ type, row, onEdit }: { type: EntityType; row: ContactOrganizationLinkRow; onEdit: () => void }) {
  return (
    <li className="flex min-w-0 items-center gap-linked-row py-linked-row-y pr-linked-row-end pl-card transition-colors hover:bg-row-hover">
      <Link to={recordPath(type, row.other.id)} className="flex min-w-0 flex-1 items-center gap-linked-row">
        <EntityAvatar type={type} title={row.other.title} />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-row-title" title={row.other.title}>
            {row.other.title}
          </span>
          {row.role && (
            <span className="truncate text-caption text-muted-foreground" title={row.role.name}>
              {row.role.name}
            </span>
          )}
        </span>
      </Link>
      <Actions actions={[{ label: `Edit ${row.other.title}`, icon: PencilIcon, onClick: onEdit }]} />
    </li>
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
    remove.mutate(row.id, { onError: (error) => toast.error(error.message) });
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
