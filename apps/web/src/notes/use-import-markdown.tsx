import { copy, markdownToRichText, noteType } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useCallback, useRef, useState } from "react";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { type Created, typePath } from "../entities/api";
import { showErrorToast, showToast } from "../undo/undo";

const words = copy.records.notes;

export function titleFromMarkdownFile(filename: string): string {
  const stripped = filename.replace(/\.(md|markdown)$/i, "").trim();
  return stripped || words.untitled;
}

export function useImportMarkdown() {
  const inputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const [importing, setImporting] = useState(false);

  const open = useCallback(() => {
    inputRef.current?.click();
  }, []);

  const invalidate = useCallback(() => queryClient.invalidateQueries({ queryKey: entitiesKey }), [queryClient]);

  const onChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = "";
      if (files.length === 0) return;
      setImporting(true);
      try {
        const prepared = await Promise.all(
          files.map(async (file) => ({
            title: titleFromMarkdownFile(file.name),
            body: markdownToRichText(await file.text()),
          })),
        );
        const results = await Promise.allSettled(prepared.map((payload) => apiRequest<Created>(typePath(noteType), { method: "POST", body: payload })));
        const imported = results.filter((result) => result.status === "fulfilled").length;
        const failed = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
        if (imported > 0) await invalidate();
        if (failed) showErrorToast(failed.reason, words.importError(files.length));
        else showToast(words.imported(imported));
      } catch (error) {
        showErrorToast(error, words.importError(files.length));
      } finally {
        setImporting(false);
      }
    },
    [invalidate],
  );

  const input = <input ref={inputRef} type="file" accept=".md,.markdown,text/markdown,text/plain" multiple className="hidden" onChange={(event) => void onChange(event)} />;

  return { open, input, importing };
}
