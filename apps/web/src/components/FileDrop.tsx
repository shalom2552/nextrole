import { copy, type FileKind, fileKindMaxBytes } from "@nextrole/shared";
import { FileIcon, UploadIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { sizeText } from "@/lib/size-text";
import { cn } from "@/lib/utils";
import { useMatches } from "../hooks/use-below";
import { ErrorText } from "./ErrorText";
import { IconButton } from "./IconButton";

const words = copy.common.components.fileDrop;

interface FileDropProps {
  kind: FileKind;
  multiple?: boolean;
  files: readonly File[];
  onFilesChange: (files: File[]) => void;
  disabled?: boolean;
  describedBy?: string;
}

interface Arrival {
  files: File[];
  folders: string[];
}

const sameFile = (a: File, b: File) => a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

const fileKey = (file: File) => `${file.name}\u0000${file.size}\u0000${file.lastModified}`;

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot).toLowerCase() : "";
}

function typeFits(kind: FileKind, type: string): boolean {
  return kind.types.some((allowed) => (allowed.endsWith("/*") ? type.startsWith(allowed.slice(0, -1)) : type === allowed));
}

function fileProblem(kind: FileKind, file: File): string | null {
  if (!kind.extensions.includes(extensionOf(file.name)) && !typeFits(kind, file.type)) return words.wrongKindError(file.name, kind.name);
  if (file.size > fileKindMaxBytes(kind)) return words.tooLargeError(file.name, kind.maxMegabytes);
  return null;
}

const zones: HTMLElement[] = [];

const takesDrops = (zone: HTMLElement | null) => zone !== null && zones.filter((other) => !other.closest("[inert]")).at(-1) === zone;

const carriesFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes("Files");

function dropped(transfer: DataTransfer): Arrival {
  const items = Array.from(transfer.items ?? []).filter((item) => item.kind === "file");
  if (items.length === 0) return { files: Array.from(transfer.files), folders: [] };
  const arrival: Arrival = { files: [], folders: [] };
  for (const item of items) {
    const entry = item.webkitGetAsEntry?.();
    const file = item.getAsFile();
    if (entry?.isDirectory) arrival.folders.push(entry.name);
    else if (file) arrival.files.push(file);
  }
  return arrival;
}

export function FileDrop({ kind, multiple = false, files, onFilesChange, disabled = false, describedBy }: FileDropProps) {
  const pointer = useMatches("(any-hover: hover)");
  const input = useRef<HTMLInputElement>(null);
  const chooser = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const refocus = useRef<number | null>(null);
  const shown = useRef<readonly File[]>(files);
  shown.current = files;
  const limitId = useId();
  const description = [describedBy, limitId].filter(Boolean).join(" ");
  const [problems, setProblems] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);

  function add({ files: incoming, folders }: Arrival) {
    if (incoming.length + folders.length === 0) return;
    if (!multiple && incoming.length + folders.length > 1) {
      setProblems([words.oneFileError]);
      return;
    }
    const found = folders.map(words.folderError);
    const kept: File[] = [];
    const current = shown.current;
    const known = multiple ? [...current] : [];
    for (const file of incoming) {
      const problem = fileProblem(kind, file);
      if (problem) found.push(problem);
      else if (!known.some((other) => sameFile(other, file))) {
        known.push(file);
        kept.push(file);
      }
    }
    setProblems([...new Set(found)]);
    if (kept.length === 0) return;
    const next = multiple ? [...current, ...kept] : kept;
    shown.current = next;
    onFilesChange(next);
  }

  const latest = useRef({ add, disabled });
  latest.current = { add, disabled };

  useEffect(() => {
    const zone = root.current;
    if (!zone) return;
    zones.push(zone);
    let depth = 0;
    const settle = () => {
      depth = 0;
      setDragging(false);
    };
    const enter = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      depth += 1;
      if (!latest.current.disabled && takesDrops(zone)) setDragging(true);
    };
    const over = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer && takesDrops(zone)) event.dataTransfer.dropEffect = latest.current.disabled ? "none" : "copy";
    };
    const leave = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const drop = (event: DragEvent) => {
      if (!carriesFiles(event)) return;
      settle();
      event.preventDefault();
      if (event.dataTransfer && !latest.current.disabled && takesDrops(zone)) latest.current.add(dropped(event.dataTransfer));
    };
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    window.addEventListener("dragend", settle);
    return () => {
      zones.splice(zones.indexOf(zone), 1);
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
      window.removeEventListener("dragend", settle);
    };
  }, []);

  useEffect(() => {
    if (refocus.current === null) return;
    const buttons = list.current?.querySelectorAll("button") ?? [];
    const next = buttons[Math.min(refocus.current, buttons.length - 1)] ?? chooser.current;
    refocus.current = null;
    next?.focus();
  });

  function remove(file: File) {
    setProblems([]);
    refocus.current = files.indexOf(file);
    const next = files.filter((other) => other !== file);
    shown.current = next;
    onFilesChange(next);
  }

  const choose = () => input.current?.click();
  const limit = words.limit(kind.name, kind.maxMegabytes);

  return (
    <div ref={root} className="flex flex-col gap-fields">
      {pointer ? (
        <button
          ref={chooser}
          type="button"
          disabled={disabled}
          data-dragging={dragging || undefined}
          aria-describedby={description}
          onClick={choose}
          className="flex min-h-drop w-full flex-col items-center justify-center gap-buttons rounded-drop border border-input border-dashed bg-row-hover px-card py-card text-center text-body text-muted-foreground outline-none transition-colors enabled:hover:border-ring enabled:hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-disabled data-dragging:border-primary data-dragging:bg-primary-tint data-dragging:text-foreground"
        >
          <UploadIcon aria-hidden className="size-drop-icon" />
          {dragging ? (
            <span>{words.dropNow(multiple)}</span>
          ) : (
            <span>
              {words.dropPrompt(multiple)} <span className="text-row-title text-foreground">{words.chooseInline(multiple)}</span>
            </span>
          )}
          <span id={limitId} aria-hidden className="text-caption text-muted-foreground">
            {limit}
          </span>
        </button>
      ) : (
        <div className="flex flex-col gap-label">
          <Button ref={chooser} type="button" variant="outline" disabled={disabled} aria-describedby={description} onClick={choose} className="w-full">
            <UploadIcon aria-hidden data-icon="inline-start" />
            {words.choose(multiple)}
          </Button>
          <p id={limitId} className="text-caption text-muted-foreground">
            {limit}
          </p>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept={[...kind.extensions, ...kind.types].join(",")}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(event) => {
          const picked = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          add({ files: picked, folders: [] });
        }}
      />
      {problems.length > 0 && (
        <div className="flex flex-col gap-rows">
          {problems.map((problem) => (
            <ErrorText key={problem}>{problem}</ErrorText>
          ))}
        </div>
      )}
      <div aria-live="polite" className="empty:hidden">
        {files.length > 0 && (
          <ul ref={list} aria-label={words.chosen(multiple)} className="flex flex-col gap-rows">
            {files.map((file) => (
              <li key={fileKey(file)} className="flex min-h-control min-w-0 items-center gap-icon-label rounded-item bg-muted py-label ps-button-x">
                <FileIcon aria-hidden className="size-icon shrink-0 text-muted-foreground" />
                <span className={cn("min-w-0 flex-1 text-body", pointer ? "truncate" : "wrap-break-word")}>{file.name}</span>
                <span className="shrink-0 text-caption text-muted-foreground">{sizeText(file.size)}</span>
                <IconButton label={words.remove(file.name)} tooltip={copy.common.remove} icon={XIcon} size="icon" disabled={disabled} onClick={() => remove(file)} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
