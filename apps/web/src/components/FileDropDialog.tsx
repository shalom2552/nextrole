import { copy, type FileKind } from "@nextrole/shared";
import { LoaderCircleIcon, TriangleAlertIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { FileDrop } from "./FileDrop";
import { DialogViewBody, ResponsiveDialog, useDialogView } from "./ResponsiveDialog";

interface FileDropDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  warning?: string;
  kind: FileKind;
  multiple?: boolean;
  actionLabel: string;
  destructive?: boolean;
  onSubmit: (files: File[]) => unknown;
}

const isPromise = (value: unknown): value is Promise<unknown> => typeof (value as Promise<unknown> | undefined)?.then === "function";

export function FileDropDialog({ open, onOpenChange, title, description, ...body }: FileDropDialogProps) {
  const [opened, setOpened] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setOpened((count) => count + 1);
  }
  return (
    <ResponsiveDialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <FileDropBody key={opened} {...body} />
    </ResponsiveDialog>
  );
}

type BodyProps = Omit<FileDropDialogProps, "open" | "onOpenChange" | "title" | "description">;

function FileDropBody({ warning: openingWarning, kind, multiple = false, actionLabel, destructive = false, onSubmit }: BodyProps) {
  const view = useDialogView();
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const live = useRef(true);
  const sending = useRef(false);
  const warningId = useId();
  const [warning] = useState(openingWarning);

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  function submit() {
    if (files.length === 0 || sending.current) return;
    const result = onSubmit(files);
    if (!isPromise(result)) return view.close();
    sending.current = true;
    setPending(true);
    result.then(
      () => live.current && view.close(),
      () => {
        sending.current = false;
        if (live.current) setPending(false);
      },
    );
  }

  return (
    <DialogViewBody
      footer={
        <>
          <Button type="button" variant="outline" onClick={view.close}>
            {copy.common.cancel}
          </Button>
          <Button type="button" variant={destructive ? "destructive" : "default"} disabled={files.length === 0} aria-disabled={pending || undefined} onClick={submit}>
            {pending && <LoaderCircleIcon aria-hidden data-icon="inline-start" className="animate-spin" />}
            {actionLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-fields">
        {warning && (
          <p id={warningId} className="flex gap-icon-label text-body">
            <span className="flex h-lh shrink-0 items-center">
              <TriangleAlertIcon aria-hidden className="size-icon text-destructive" />
            </span>
            {warning}
          </p>
        )}
        <FileDrop describedBy={warning && warningId} kind={kind} multiple={multiple} files={files} onFilesChange={setFiles} disabled={pending} />
      </div>
    </DialogViewBody>
  );
}
