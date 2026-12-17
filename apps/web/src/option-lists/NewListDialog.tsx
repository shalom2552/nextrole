import { copy, maxListTitleLength, parseListTitle } from "@nextrole/shared";
import { inputName } from "../components/native-input";
import { ResponsiveDialog } from "../components/ResponsiveDialog";
import { useCreateList } from "./api";
import { NameFormView } from "./NameFormView";

const text = copy.optionLists.newList;

interface NewListDialogProps {
  open: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
  initialName?: string;
}

export function NewListDialog({ open, onClose, onCreated, initialName }: NewListDialogProps) {
  return (
    <ResponsiveDialog open={open} onOpenChange={(next) => !next && onClose()} title={text.title} description={text.description}>
      <NewListView onCreated={onCreated} initialName={initialName} />
    </ResponsiveDialog>
  );
}

function checkTitle(name: string) {
  const title = parseListTitle(name);
  return title.ok ? { ok: true as const, value: { title: title.value } } : title;
}

function NewListView({ onCreated, initialName }: Pick<NewListDialogProps, "onCreated" | "initialName">) {
  const create = useCreateList();
  return (
    <NameFormView
      inputName={inputName("lists", "new-list")}
      maxLength={maxListTitleLength}
      initialName={initialName}
      words={{ submit: text.createButton, submitting: text.creating, error: text.error }}
      check={checkTitle}
      write={create}
      onDone={({ id }) => onCreated(id)}
    />
  );
}
