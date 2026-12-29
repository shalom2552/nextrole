import { copy, noteType } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useRef, useState } from "react";
import { apiRequest, errorReason, failedBecause } from "../api/client";
import { entitiesKey } from "../api/keys";
import { type Created, typePath } from "../entities/api";
import { showMessageToast, showToast } from "../undo/undo";

const words = copy.records.notes;

export function titleFromMarkdownFile(filename: string): string {
  const stripped = filename.replace(/\.(md|markdown)$/i, "").trim();
  return stripped || words.untitled;
}

interface Failure {
  name: string;
  reason: string | undefined;
}

async function importFile(file: File): Promise<Failure | null> {
  try {
    const { markdownToRichText } = await import("@nextrole/shared/markdown");
    const body = markdownToRichText(await file.text(), { joinsLines: true });
    await apiRequest<Created>(typePath(noteType), { method: "POST", body: { title: titleFromMarkdownFile(file.name), body } });
    return null;
  } catch (error) {
    return { name: file.name, reason: errorReason(error) };
  }
}

function failedMessage(imported: number, failures: readonly Failure[]): string {
  const failed = words.importError(failures.map((failure) => failure.name));
  const [reason, ...others] = new Set(failures.map((failure) => failure.reason ?? copy.common.tryAgain));
  const message = reason === undefined || others.length > 0 ? failed : failedBecause(failed, reason);
  return imported > 0 ? `${words.importedSome(imported)} ${message}` : message;
}

export function useImportMarkdown(onImported: () => void) {
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const [importing, setImporting] = useState(false);

  const open = () => inputRef.current?.click();

  const onChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length === 0) return;
    setImporting(true);
    const failures = (await Promise.all(files.map(importFile))).filter((failure) => failure !== null);
    const imported = files.length - failures.length;
    if (imported > 0) {
      await queryClient.invalidateQueries({ queryKey: entitiesKey });
      onImported();
    }
    if (failures.length > 0) showMessageToast(failedMessage(imported, failures));
    else showToast(words.imported(imported));
    setImporting(false);
  };

  const input = <input ref={inputRef} type="file" accept=".md,.markdown,text/markdown,text/plain" multiple className="hidden" onChange={(event) => void onChange(event)} />;

  return { open, input, importing };
}
