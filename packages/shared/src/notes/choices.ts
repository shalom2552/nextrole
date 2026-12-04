import { shortened } from "../copy/format.js";
import type { Reminder } from "../fields/reminder.js";
import type { ReminderState } from "../fixed-lists.js";
import { docText } from "../lists/kinds.js";
import { type RichTextDoc, richTextExcerpt } from "../rich-text/rich-text.js";

export interface NoteChoice {
  id: string;
  title: string;
  preview: string;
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

export const notePreviewLength = 300;

export const compactLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");

export const noteText = (body: unknown) => docText(body, "@");

export const noteBodyOf = (body: unknown): RichTextDoc | null => (body ? richTextExcerpt(body as RichTextDoc, 1200, 30) : null);

export const notePreviewOf = (text: string) => shortened(compactLines(text), notePreviewLength);
