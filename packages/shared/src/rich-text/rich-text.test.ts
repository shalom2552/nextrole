import { expect, test } from "vitest";
import { copy } from "../copy/index.js";
import { mentionTargets, parseRichText, richTextExcerpt, richTextFirstLine } from "./rich-text.js";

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
  expect(parseRichText("Notes", input)).toEqual({ ok: false, message: copy.server.richTextError("Notes") });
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

test("task lists validate and derive plain text per item", () => {
  const doc = {
    type: "doc",
    content: [
      {
        type: "taskList",
        content: [
          { type: "taskItem", attrs: { checked: false }, content: [paragraph(text("Send CV"))] },
          { type: "taskItem", attrs: { checked: true }, content: [paragraph(text("Prep questions"))] },
        ],
      },
    ],
  };

  const result = parseRichText("Notes", doc);

  expect(result).toEqual({ ok: true, value: { doc, text: "Send CV\nPrep questions" } });
});

test("keeps web and mail links", () => {
  const doc = {
    type: "doc",
    content: [paragraph(text("Site", [{ type: "link", attrs: { href: "https://acme.example" } }]), text(" "), text("Mail", [{ type: "link", attrs: { href: "mailto:dana@acme.example" } }]))],
  };

  const result = parseRichText("Notes", doc);

  expect(result.ok && result.value?.text).toBe("Site Mail");
});

function mention(type: unknown, id: unknown, label: unknown) {
  return { type: "mention", attrs: { type, id, label } };
}

test("a mention reads as @ and its label in plain text", () => {
  const doc = { type: "doc", content: [paragraph(text("Call "), mention("contacts", "c1", "Dana Levi"), text(" soon."))] };

  const result = parseRichText("Notes", doc);

  expect(result.ok && result.value?.text).toBe("Call @Dana Levi soon.");
});

test("a mention's gone mark is a fact of the read and is never stored", () => {
  const gone = { type: "mention", attrs: { type: "contacts", id: "c1", label: "Dana", gone: true } };

  const result = parseRichText("Notes", { type: "doc", content: [paragraph(gone)] });

  expect(result.ok && result.value?.doc.content?.[0]?.content?.[0]?.attrs).not.toHaveProperty("gone");
});

test("a mention may name a Note, as any linkable record; an Interaction is not linkable", () => {
  const ok = parseRichText("Notes", { type: "doc", content: [paragraph(mention("notes", "n1", "Prep questions"))] });
  expect(ok.ok && ok.value?.text).toBe("@Prep questions");
  expect(parseRichText("Notes", { type: "doc", content: [paragraph(mention("interactions", "i1", "Call"))] }).ok).toBe(false);
});

test.each([
  ["a type that is not an entity", mention("video", "c1", "Dana")],
  ["no type", mention(null, "c1", "Dana")],
  ["no id", mention("contacts", null, "Dana")],
  ["an empty id", mention("contacts", "", "Dana")],
  ["a number id", mention("contacts", 7, "Dana")],
  ["no label", mention("contacts", "c1", null)],
  ["an empty label", mention("contacts", "c1", "")],
])("rejects a mention with %s", (_, node) => {
  expect(parseRichText("Notes", { type: "doc", content: [paragraph(node)] })).toEqual({
    ok: false,
    message: copy.server.richTextError("Notes"),
  });
});

test("lists each mentioned record once, in document order", () => {
  const doc = {
    type: "doc",
    content: [
      paragraph(mention("organizations", "o1", "Acme"), text(" and "), mention("contacts", "c1", "Dana")),
      { type: "bulletList", content: [{ type: "listItem", content: [paragraph(mention("organizations", "o1", "Acme"))] }] },
    ],
  };

  expect(mentionTargets(doc)).toEqual([
    { type: "organizations", id: "o1" },
    { type: "contacts", id: "c1" },
  ]);
});

test("a lone surrogate half in the document becomes U+FFFD, in its text too", () => {
  const doc = { type: "doc", content: [paragraph(text(`Met Dana ${String.fromCharCode(0xd83d)}`))] };

  expect(parseRichText("Notes", doc)).toEqual({
    ok: true,
    value: { doc: { type: "doc", content: [paragraph(text("Met Dana \uFFFD"))] }, text: "Met Dana \uFFFD" },
  });
});

test("a NUL is dropped from the document and its text, and a text node of only NUL goes", () => {
  const nul = String.fromCharCode(0);
  const doc = { type: "doc", content: [paragraph(text(`Met${nul} Dana`)), paragraph(text(nul))] };

  expect(parseRichText("Notes", doc)).toEqual({
    ok: true,
    value: { doc: { type: "doc", content: [paragraph(text("Met Dana")), { type: "paragraph" }] }, text: "Met Dana\n" },
  });
});

test("the first line is the first block with text, a mention read as @ and its label", () => {
  const doc = { type: "doc", content: [paragraph(), paragraph(text("  Call "), mention("contacts", "c1", "Dana Levi"), text(" soon.")), paragraph(text("Then lunch."))] };

  expect(richTextFirstLine(doc)).toBe("Call @Dana Levi soon.");
});

test.each([
  ["no notes", null],
  ["an empty document", { type: "doc", content: [paragraph()] }],
  ["a document that does not parse", { type: "doc", content: [{ type: "video" }] }],
])("the first line of %s is empty", (_, input) => {
  expect(richTextFirstLine(input)).toBe("");
});

test("an excerpt keeps a short document whole, and cuts a long one inside its text or after its last kept block", () => {
  const para = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
  const short = { type: "doc", content: [para("One"), para("Two")] };
  expect(richTextExcerpt(short, 10, 5)).toBe(short);
  expect(richTextExcerpt({ type: "doc", content: [para("Hello"), para("world")] }, 7, 5)).toEqual({ type: "doc", content: [para("Hello"), para("wo")] });
  expect(richTextExcerpt({ type: "doc", content: [{ type: "bulletList", content: ["a", "b", "c"].map((text) => ({ type: "listItem", content: [para(text)] })) }] }, 100, 2)).toEqual({
    type: "doc",
    content: [{ type: "bulletList", content: ["a", "b"].map((text) => ({ type: "listItem", content: [para(text)] })) }],
  });
});
