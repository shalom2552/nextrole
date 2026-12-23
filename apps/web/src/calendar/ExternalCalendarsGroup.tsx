import { copy, type ExternalCalendar, externalCalendarNameMax, readDate } from "@nextrole/shared";
import { LoaderCircleIcon, PencilIcon, RefreshCwIcon, Trash2Icon } from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiError, errorMessage } from "../api/client";
import { MoreMenu } from "../components/Actions";
import { CardFootRow } from "../components/CardRow";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { IconButton } from "../components/IconButton";
import { IconSwap } from "../components/IconSwap";
import { Loaded, LoadingBlock } from "../components/LoadError";
import { inputName, nativeInput } from "../components/native-input";
import { DialogViewBody, ResponsiveDialog } from "../components/ResponsiveDialog";
import { RowGroup } from "../components/RowGroup";
import { SettingRow } from "../components/SettingRow";
import { useToday } from "../hooks/use-today";
import { useAddExternalCalendar, useExternalCalendars, useRemoveExternalCalendar, useSyncExternalCalendar, useUpdateExternalCalendar } from "./external-api";

const words = copy.app.settings.calendar.connected;

type EditingState = { mode: "add" } | { mode: "edit"; calendar: ExternalCalendar };

export function ExternalCalendarsGroup() {
  const calendars = useExternalCalendars();
  const sync = useSyncExternalCalendar();
  const remove = useRemoveExternalCalendar();
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [removing, setRemoving] = useState<ExternalCalendar | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);

  const openRemove = (calendar: ExternalCalendar) => {
    setRemoving(calendar);
    setRemoveOpen(true);
  };

  return (
    <>
      <RowGroup title={words.title} description={words.description}>
        <Loaded query={calendars} title={words.loadError} loading={<LoadingBlock size="card" />} inline className="px-card py-setting-row-y">
          {(list) => (
            <>
              {list.map((calendar) => (
                <ConnectedCalendarRow
                  key={calendar.id}
                  calendar={calendar}
                  syncing={sync.isPending && sync.variables === calendar.id}
                  onSync={() => sync.mutate(calendar.id)}
                  onEdit={() => setEditing({ mode: "edit", calendar })}
                  onRemove={() => openRemove(calendar)}
                />
              ))}
              <CardFootRow label={words.add} onClick={() => setEditing({ mode: "add" })} />
            </>
          )}
        </Loaded>
      </RowGroup>
      <CalendarFormDialog
        open={editing !== null}
        editing={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
      />
      {removing && (
        <ConfirmDialog
          open={removeOpen}
          title={words.removeTitle(removing.name)}
          body={words.removeBody}
          confirmLabel={words.remove}
          confirmDisabled={remove.isPending}
          purpose="delete"
          onConfirm={() => {
            setRemoveOpen(false);
            remove.mutate(removing.id);
          }}
          onCancel={() => setRemoveOpen(false)}
        />
      )}
    </>
  );
}

interface ConnectedCalendarRowProps {
  calendar: ExternalCalendar;
  syncing: boolean;
  onSync: () => void;
  onEdit: () => void;
  onRemove: () => void;
}

function ConnectedCalendarRow({ calendar, syncing, onSync, onEdit, onRemove }: ConnectedCalendarRowProps) {
  const today = useToday();
  const syncedText = calendar.lastSyncedAt ? copy.calendar.syncedAt(readDate(calendar.lastSyncedAt, today, { time: true })) : words.neverSynced;
  const meta = calendar.source === calendar.host ? calendar.host : `${calendar.source} · ${calendar.host}`;

  return (
    <SettingRow
      label={calendar.name}
      description={
        <span className="flex flex-col gap-chips">
          <span>{`${meta} · ${syncedText}`}</span>
          {calendar.lastError && <span className="text-destructive">{calendar.lastError}</span>}
        </span>
      }
      layout="inline-fixed"
    >
      <div className="flex items-center gap-buttons">
        <IconButton
          label={words.syncNow}
          tooltip={words.syncNow}
          icon={<IconSwap state={syncing} icon={syncing ? <LoaderCircleIcon className="animate-spin" /> : RefreshCwIcon} />}
          variant="outline"
          size="icon"
          disabled={syncing}
          onClick={onSync}
        />
        <MoreMenu
          actions={[
            { label: words.edit, icon: PencilIcon, onClick: onEdit },
            { label: words.remove, icon: Trash2Icon, variant: "destructive", separated: true, onClick: onRemove },
          ]}
        />
      </div>
    </SettingRow>
  );
}

interface CalendarFormDialogProps {
  open: boolean;
  editing: EditingState | null;
  onOpenChange: (open: boolean) => void;
}

function CalendarFormDialog({ open, editing, onOpenChange }: CalendarFormDialogProps) {
  const isEdit = editing?.mode === "edit";
  const calendar = isEdit ? editing.calendar : null;
  const title = isEdit ? words.editTitle : words.add;
  const key = calendar ? `edit-${calendar.id}` : "add";

  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={title} description={isEdit ? words.editDialogDescription : words.dialogDescription}>
      {editing && <CalendarFormBody key={key} editing={editing} onDone={() => onOpenChange(false)} />}
    </ResponsiveDialog>
  );
}

function CalendarFormBody({ editing, onDone }: { editing: EditingState; onDone: () => void }) {
  const isEdit = editing.mode === "edit";
  const add = useAddExternalCalendar();
  const update = useUpdateExternalCalendar();
  const [url, setUrl] = useState("");
  const [name, setName] = useState(isEdit ? editing.calendar.name : "");
  const [urlError, setUrlError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const urlId = useId();
  const nameId = useId();
  const formId = useId();
  const pending = add.isPending || update.isPending;

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setUrlError(null);
    setNameError(null);
    setFormError(null);

    const trimmedUrl = url.trim();
    const trimmedName = name.trim();

    try {
      if (isEdit) {
        await update.mutateAsync({
          id: editing.calendar.id,
          patch: { ...(trimmedName.length > 0 && { name: trimmedName }), ...(trimmedUrl.length > 0 && { url: trimmedUrl }) },
        });
      } else {
        await add.mutateAsync({ url: trimmedUrl, ...(trimmedName.length > 0 && { name: trimmedName }) });
      }
      onDone();
    } catch (error) {
      if (error instanceof ApiError && error.errors) {
        if (error.errors.url) setUrlError(error.errors.url);
        if (error.errors.name) setNameError(error.errors.name);
        if (!error.errors.url && !error.errors.name) setFormError(error.message);
        return;
      }
      setFormError(errorMessage(error, isEdit ? words.updateError : words.addError));
    }
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={onDone}>
            {copy.common.cancel}
          </Button>
          <Button type="submit" form={formId} disabled={pending}>
            {pending && <LoaderCircleIcon aria-hidden data-icon="inline-start" className="animate-spin" />}
            {isEdit ? copy.common.save : copy.common.add}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={(event) => void onSubmit(event)}>
        <FieldGroup>
          <Field data-invalid={urlError !== null || undefined}>
            <FieldLabel htmlFor={urlId}>{words.urlLabel}</FieldLabel>
            <Input
              id={urlId}
              type="url"
              {...nativeInput.url}
              name={inputName("calendar", "external-url")}
              placeholder={isEdit ? words.urlKeepPlaceholder : words.urlPlaceholder}
              value={url}
              aria-invalid={urlError !== null || undefined}
              onChange={(event) => {
                setUrl(event.target.value);
                if (urlError) setUrlError(null);
                if (formError) setFormError(null);
              }}
            />
            {urlError && <FieldError>{urlError}</FieldError>}
          </Field>
          <Field data-invalid={nameError !== null || undefined}>
            <FieldLabel htmlFor={nameId}>{words.nameLabel}</FieldLabel>
            <Input
              id={nameId}
              {...nativeInput.text}
              name={inputName("calendar", "external-name")}
              placeholder={words.namePlaceholder}
              maxLength={externalCalendarNameMax}
              value={name}
              aria-invalid={nameError !== null || undefined}
              onChange={(event) => {
                setName(event.target.value);
                if (nameError) setNameError(null);
                if (formError) setFormError(null);
              }}
            />
            {nameError && <FieldError>{nameError}</FieldError>}
          </Field>
          {formError && <FieldError>{formError}</FieldError>}
        </FieldGroup>
      </form>
    </DialogViewBody>
  );
}
