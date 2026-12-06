import { expect, test } from "vitest";
import { notePreviewOf } from "./choices.js";

const doc = (...lines: string[]) => ({ type: "doc", content: lines.map((line) => (line ? { type: "paragraph", content: [{ type: "text", text: line }] } : { type: "paragraph" })) });

test("a preview drops blank lines and the space around each line", () => {
  expect(notePreviewOf(doc("", "  Ask about on-call  ", "", "", "Bring the story."))).toBe("Ask about on-call\nBring the story.");
  expect(notePreviewOf(null)).toBe("");
});
