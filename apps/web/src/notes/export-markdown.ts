import { copy, type EntityRecord, type RichTextDoc } from "@nextrole/shared";
import { downloadBlob } from "../lib/download";

const words = copy.records.notes;

export function markdownFilename(record: EntityRecord): string {
  const raw = typeof record.values.title === "string" ? record.values.title.trim() : "";
  const cleaned = raw.replace(/[<>:"/\\|?*]/g, "").trim();
  return `${cleaned || words.untitled}.md`;
}

export async function exportNoteMarkdown(record: EntityRecord) {
  const { richTextToMarkdown } = await import("@nextrole/shared/markdown");
  const markdown = richTextToMarkdown((record.values.body as RichTextDoc | null) ?? null);
  downloadBlob(new Blob([markdown], { type: "text/markdown;charset=utf-8" }), markdownFilename(record));
}
