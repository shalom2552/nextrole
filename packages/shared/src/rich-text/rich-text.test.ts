import { expect, test } from "vitest";
import { parseRichText } from "./rich-text.js";

function paragraph(...content: object[]) {
  return { type: "paragraph", content };
}

function text(value: string, marks?: object[]) {
  return marks ? { type: "text", text: value, marks } : { type: "text", text: value };
}

test("keeps the document and derives its plain text, one line per block", () => {
  const doc = {
    type: "doc",
    content: [paragraph(text("Met "), text("Dana", [{ type: "bold" }]), text(" at the fair.")), paragraph(text("Follow up Friday."))],
  };

  expect(parseRichText("Notes", doc)).toEqual({ ok: true, value: { doc, text: "Met Dana at the fair.\nFollow up Friday." } });
});

test.each([
  ["a string", "Met Dana"],
  ["a node that is not a document", paragraph(text("Met Dana"))],
  ["an unknown node", { type: "doc", content: [{ type: "video" }] }],
  ["an unknown mark", { type: "doc", content: [paragraph(text("Dana", [{ type: "glow" }]))] }],
  ["content its parent cannot hold", { type: "doc", content: [paragraph(paragraph(text("Dana")))] }],
  ["an empty text node", { type: "doc", content: [paragraph(text(""))] }],
  ["content that is not a node", { type: "doc", content: [null] }],
  ["a link that runs script", { type: "doc", content: [paragraph(text("Dana", [{ type: "link", attrs: { href: "javascript:alert(1)" } }]))] }],
])("rejects %s", (_, input) => {
  expect(parseRichText("Notes", input)).toEqual({ ok: false, message: "Notes must be a rich-text document." });
});

test("stores the document as the schema reads it, dropping what it does not know", () => {
  const input = { type: "doc", content: [{ ...paragraph(text("Dana")), color: "red", attrs: { size: 3 } }], version: 2 };

  expect(parseRichText("Notes", input)).toEqual({
    ok: true,
    value: { doc: { type: "doc", content: [paragraph(text("Dana"))] }, text: "Dana" },
  });
});

test.each([
  ["nothing", null],
  ["an empty document", { type: "doc", content: [{ type: "paragraph" }] }],
  ["a document of empty paragraphs", { type: "doc", content: [{ type: "paragraph" }, { type: "paragraph" }] }],
])("reads %s as no notes", (_, input) => {
  expect(parseRichText("Notes", input)).toEqual({ ok: true, value: null });
});

test("lists, quotes and line breaks each start a new line of plain text", () => {
  const doc = {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [text("Call")] },
      {
        type: "bulletList",
        content: [
          { type: "listItem", content: [paragraph(text("Salary"))] },
          { type: "listItem", content: [paragraph(text("Start date"))] },
        ],
      },
      { type: "blockquote", content: [paragraph(text("We move fast"), { type: "hardBreak" }, text("and break nothing"))] },
    ],
  };

  const result = parseRichText("Notes", doc);

  expect(result.ok && result.value?.text).toBe("Call\nSalary\nStart date\nWe move fast\nand break nothing");
});

test("keeps web and mail links", () => {
  const doc = {
    type: "doc",
    content: [paragraph(text("Site", [{ type: "link", attrs: { href: "https://acme.example" } }]), text(" "), text("Mail", [{ type: "link", attrs: { href: "mailto:dana@acme.example" } }]))],
  };

  const result = parseRichText("Notes", doc);

  expect(result.ok && result.value?.text).toBe("Site Mail");
});
