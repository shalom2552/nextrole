import {
  type LinkDefinition,
  type LinkedFrom,
  type LinkRowOf,
  type LinkSide,
  linkSideType,
  namedByText,
  otherLinkSide,
  type EntityType,
} from "@nextrole/shared";
import { PencilIcon, PlusIcon } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/skeleton";
import { IconButton } from "../components/IconButton";
import { InlineField } from "../components/InlineField";
import { Loaded } from "../components/LoadError";
import { RecordSection } from "../components/RecordLayout";
import { RelationPicker } from "../components/RelationPicker";
import { DialogViewBody, ResponsiveDialog, useDialogView } from "../components/ResponsiveDialog";
import { OptionPicker } from "../option-lists/OptionPicker";
import { linkedSide, type NewLink, useCreateLink, useLinks, useRemoveLink, useUpdateLink } from "./api";
import { LinkedRecordRow } from "./LinkedRecordRow";

// "role": the link's role under each name. "record": the record's own subtitle under its name, then the role, for records
// whose name alone does not tell them apart (two Applications at one Organization).
export type LinkRowDetail = "role" | "record";

interface LinksSectionProps<Side extends string> {
  link: LinkDefinition<string, Side>;
  of: LinkedFrom<Side>;
  title?: string;
  detail?: LinkRowDetail;
  // The section's thing when "Add <type>" would not match its title ("People" adds a person).
  thing?: string;
  trailing?: (row: LinkRowOf<Side>) => ReactNode;
}

export function LinksSection<Side extends string>({ link, of, title, detail = "role", thing, trailing }: LinksSectionProps<Side>) {
  const [side, id] = linkedSide(of);
  const otherSide = otherLinkSide(link, side);
  const type = linkSideType(link, otherSide);
  const heading = title ?? type.labels.plural;
  const links = useLinks(link, of);
  const create = useCreateLink(link);
  const [editingId, setEditingId] = useState<string | null>(null);
  const rows = links.data ?? [];
  const editing = rows.find((row) => row.id === editingId);

  function add(picked: LinkSide) {
    create.mutate({ [side]: { id }, [otherSide]: picked } as NewLink<Side>, { onSuccess: ({ data }) => setEditingId(data.id) });
  }

  const singular = type.labels.singular.toLowerCase();
  const addLabel = `Add ${thing ?? singular}`;
  return (
    <RecordSection
      title={heading}
      control={
        <RelationPicker
          types={[type]}
          exclude={rows.map((row) => row.other.id)}
          label={addLabel}
          onPick={(hit) => add({ id: hit.record.id })}
          onCreate={namedByText(type) ? (name) => add({ name }) : undefined}
          // Until the links load, the picker cannot leave out the records already linked.
          trigger={<IconButton label={addLabel} icon={PlusIcon} size="icon-sm" disabled={!links.data} />}
        />
      }
    >
      <Loaded
        query={links}
        title={`Couldn't load ${heading.toLowerCase()}`}
        inline
        loading={<Skeleton role="status" aria-label="Loading" className="h-loading-row w-full" />}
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
      <ResponsiveDialog open={editing !== undefined} onOpenChange={(open) => !open && setEditingId(null)} title={editing ? sheetTitle(editing, detail) : ""}>
        {editing && <EditLinkView link={link} row={editing} />}
      </ResponsiveDialog>
    </RecordSection>
  );
}

// An Application is named by its Organization, which two of one Contact's can share, so its role goes first.
function sheetTitle({ other }: LinkRowOf, detail: LinkRowDetail) {
  return detail === "record" && other.subtitle ? `${other.subtitle}, ${other.title}` : other.title;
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
          label={`Edit ${row.other.title}`}
          tooltip="Edit"
          icon={PencilIcon}
          size="icon-sm"
          className="row-idle:unseen row-rest:opacity-idle"
          onClick={onEdit}
        />
      }
    />
  );
}

function EditLinkView({ link, row }: { link: LinkDefinition; row: LinkRowOf }) {
  const update = useUpdateLink(link);
  const remove = useRemoveLink(link);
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
          Remove
        </Button>
      }
    >
      <Field data-link-role className="gap-label">
        <FieldLabel htmlFor={id} className="text-field-label text-faint">
          {list.labels.singular}
        </FieldLabel>
        <InlineField id={id} value={row.role?.id ?? null} saveOn="change" onSave={saveRole}>
          {(field) => (
            <OptionPicker
              definition={list}
              id={field.id}
              label={list.labels.singular}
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
