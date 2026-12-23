import { expect, test } from "vitest";
import { markdownToRichText, richTextToMarkdown } from "./markdown.js";
import { parseRichText, type RichTextDoc } from "./rich-text.js";

test("converts formatted markdown to rich text and back", () => {
  const source = ["# Prep", "", "Met **Dana** and *Sam* about ~~old~~ [role](https://acme.example).", "", "- [ ] Send CV", "- [x] Book call", "", "> Move fast", "", "---"].join("\n");

  const doc = markdownToRichText(source);
  expect(doc).not.toBeNull();
  const parsed = parseRichText("Notes", doc);
  expect(parsed.ok).toBe(true);

  const out = richTextToMarkdown(doc);
  expect(out).toContain("# Prep");
  expect(out).toContain("**Dana**");
  expect(out).toContain("*Sam*");
  expect(out).toContain("~~old~~");
  expect(out).toContain("[role](https://acme.example)");
  expect(out).toContain("- [ ] Send CV");
  expect(out).toContain("- [x] Book call");
  expect(out).toContain("> Move fast");
});

test("empty or blank markdown produces null and null serializes to empty string", () => {
  expect(markdownToRichText("")).toBeNull();
  expect(markdownToRichText("   \n\n  ")).toBeNull();
  expect(richTextToMarkdown(null)).toBe("");
});

test("tables, images, and raw html stay as plain text and validate", () => {
  const source = [
    "| Role | Pay |",
    "| --- | --- |",
    "| Staff | 200k |",
    "",
    "![logo](https://acme.example/logo.png)",
    "",
    "See ![badge](https://acme.example/b.png) here",
    "",
    "<div>raw html</div>",
  ].join("\n");

  const doc = markdownToRichText(source);
  expect(doc).not.toBeNull();
  const parsed = parseRichText("Notes", doc);
  expect(parsed.ok).toBe(true);
  if (parsed.ok && parsed.value) {
    expect(parsed.value.text).toContain("| Role | Pay |");
    expect(parsed.value.text).toContain("| Staff | 200k |");
    expect(parsed.value.text).toContain("![logo](https://acme.example/logo.png)");
    expect(parsed.value.text).toContain("See ![badge](https://acme.example/b.png) here");
    expect(parsed.value.text).toContain("<div>raw html</div>");
  }
});

test("inline html stays plain text without dropping surrounding formatting", () => {
  const doc = markdownToRichText("Press <kbd>Enter</kbd> to **save**.");
  expect(doc).not.toBeNull();
  const parsed = parseRichText("Notes", doc);
  expect(parsed.ok).toBe(true);
  expect(JSON.stringify(doc)).toContain('"type":"bold"');
  if (parsed.ok && parsed.value) expect(parsed.value.text).toBe("Press <kbd>Enter</kbd> to save.");
});

test("pasted or imported @Name and mention-like syntax stay plain text", () => {
  const doc = markdownToRichText('Ask @Dana Levi and [@ id="1" label="Acme"] today.');
  expect(doc).not.toBeNull();
  expect(JSON.stringify(doc)).not.toContain('"type":"mention"');
  const parsed = parseRichText("Notes", doc);
  expect(parsed.ok && parsed.value?.text).toBe('Ask @Dana Levi and [@ id="1" label="Acme"] today.');
});

test("mentions export as @Name", () => {
  const doc: RichTextDoc = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Call " },
          { type: "mention", attrs: { id: "c1", type: "contacts", label: "Dana Levi" } },
          { type: "text", text: " soon." },
        ],
      },
    ],
  };

  expect(richTextToMarkdown(doc)).toBe("Call @Dana Levi soon.");
});

test("unsafe links in markdown are stripped to plain text so the document stays valid", () => {
  const doc = markdownToRichText("Try [click](javascript:alert(1)) and [ok](https://acme.example).");
  expect(doc).not.toBeNull();
  const parsed = parseRichText("Notes", doc);
  expect(parsed.ok).toBe(true);
  expect(JSON.stringify(doc)).not.toContain("javascript:");
  expect(JSON.stringify(doc)).toContain("https://acme.example");
});
