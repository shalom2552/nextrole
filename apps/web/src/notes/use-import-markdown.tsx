import { copy, markdownToRichText, noteType } from "@nextrole/shared";
import { useQueryClient } from "@tanstack/react-query";
import { type ChangeEvent, useCallback, useRef, useState } from "react";
import { apiRequest } from "../api/client";
import { type Created, entityWrites, typePath } from "../entities/api";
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

  const invalidate = useCallback(() => Promise.all(entityWrites.map((queryKey) => queryClient.invalidateQueries({ queryKey }))), [queryClient]);

  const onChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? []);
      event.target.value = "";
      if (files.length === 0) return;
      setImporting(true);
      let imported = 0;
      try {
        const prepared = await Promise.all(
          files.map(async (file) => ({
            title: titleFromMarkdownFile(file.name),
            body: markdownToRichText(await file.text()),
          })),
        );
        for (const payload of prepared) {
          await apiRequest<Created>(typePath(noteType), { method: "POST", body: payload });
          imported += 1;
        }
        await invalidate();
        showToast(words.imported(imported));
      } catch (error) {
        if (imported > 0) await invalidate();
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
