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

const paragraph = (...content: RichTextDoc[]): RichTextDoc => ({ type: "paragraph", content });
const text = (value: string): RichTextDoc => ({ type: "text", text: value });
const docOf = (...content: RichTextDoc[]): RichTextDoc => ({ type: "doc", content });
const link = (value: string, href: string): RichTextDoc => ({ type: "text", text: value, marks: [{ type: "link", attrs: { href } }] });

const stored = (doc: RichTextDoc | null) => {
  const parsed = parseRichText("Notes", doc);
  return parsed.ok ? parsed.value : undefined;
};

test("ordinary text is written as it reads", () => {
  for (const line of ["AT&T, R&D and Q&A", "5 < 6 > 4", "snake_case_word", "a #1 role - paid", "Call at 9:30."]) expect(richTextToMarkdown(docOf(paragraph(text(line))))).toBe(line);
});

test("a link shown as its address is written as the address, and comes back a link", () => {
  const doc = docOf(paragraph(text("See "), link("https://acme.example/a_b", "https://acme.example/a_b"), text(" today")));

  expect(richTextToMarkdown(doc)).toBe("See https://acme.example/a_b today");
  expect(stored(markdownToRichText(richTextToMarkdown(doc)))).toEqual(stored(doc));
});

test.each([
  "# Not a heading",
  "- not a list",
  "+ not a list",
  "1. not a list",
  "2) not a list",
  "> not a quote",
  "---",
  "===",
  "-",
  "a &amp; b",
  "<b>x</b> <!-- y -->",
  "*x* _y_ `z` [a](b) ~~c~~",
  "C:\\new\\<b>",
  "\\&amp;",
])("text that looks like markdown stays text through export and import: %s", (line) => {
  const doc = docOf(paragraph(text("Before")), paragraph(text(line)), { type: "bulletList", content: [{ type: "listItem", content: [paragraph(text(line))] }] });

  expect(stored(markdownToRichText(richTextToMarkdown(doc)))).toEqual(stored(doc));
});

test("line breaks inside a paragraph survive export and import", () => {
  const out = richTextToMarkdown(docOf(paragraph(text("one\n- two\n==="))));

  expect(stored(markdownToRichText(out, { joinsLines: true }))).toEqual(stored(docOf(paragraph(text("one"), { type: "hardBreak" }, text("- two"), { type: "hardBreak" }, text("===")))));
});

test("a code block that holds a fence comes back whole", () => {
  const doc = docOf({ type: "codeBlock", attrs: { language: "md" }, content: [text("```\nx & <y>\n```")] }, paragraph(text("after")));

  expect(stored(markdownToRichText(richTextToMarkdown(doc)))).toEqual(stored(doc));
});

test("a table is still a table after import and export", () => {
  const table = ["| Role | Pay |", "| --- | --- |", "| **Staff** | 200k |"];

  const out = richTextToMarkdown(markdownToRichText(["Before", "", ...table, "", "After"].join("\n")));

  expect(out.split("\n").map((line) => line.trimEnd())).toEqual(["Before", "", ...table, "", "After"]);
});

test("an import joins wrapped lines, and leaves code and hard breaks alone", () => {
  const source = "wrapped at\na **short\nwidth**  \nnew line\n\n- item\n  goes on\n\n```\na\nb\n```";

  expect(stored(markdownToRichText(source, { joinsLines: true }))?.text).toBe("wrapped at a short width\nnew line\nitem goes on\na\nb");
  expect(stored(markdownToRichText("one\ntwo"))?.text).toBe("one\ntwo");
});
