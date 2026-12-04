import type { Reminder } from "../fields/reminder.js";
import type { ReminderState } from "../fixed-lists.js";
import { docText } from "../lists/kinds.js";
import { type RichTextDoc, richTextExcerpt } from "../rich-text/rich-text.js";

export interface NoteChoice {
  id: string;
  title: string;
  reminder: Reminder | null;
  state: ReminderState;
  color: string | null;
  body: RichTextDoc | null;
  createdAt: string;
  updatedAt: string;
}

export interface NoteChoices {
  notes: NoteChoice[];
  total: number;
}

export const noteChoicesShown = 20;

export const noteChoicesMax = 50;

export const noteExcerptChars = 1200;

export const noteExcerptBlocks = 30;

const compactLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");

export const noteText = (body: unknown) => docText(body, "@");

export const notePreviewOf = (body: unknown) => compactLines(noteText(body));

export const noteBodyOf = (body: unknown): RichTextDoc | null => (body ? richTextExcerpt(body as RichTextDoc, noteExcerptChars, noteExcerptBlocks) : null);
