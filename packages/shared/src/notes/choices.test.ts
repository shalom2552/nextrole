import { expect, test } from "vitest";
import { notePreviewLength, notePreviewOf } from "./choices.js";

test("a preview drops blank lines and the space around each line", () => {
  expect(notePreviewOf("\n  Ask @Maya about on-call  \n\n\nBring the story.\n")).toBe("Ask @Maya about on-call\nBring the story.");
  expect(notePreviewOf("")).toBe("");
});

test("a long text is cut at a word near the limit, with an ellipsis", () => {
  const preview = notePreviewOf("word ".repeat(200));
  expect(preview.length).toBeLessThanOrEqual(notePreviewLength + 1);
  expect(preview.endsWith("word…")).toBe(true);
});
