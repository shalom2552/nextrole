import { expect, test } from "vitest";
import { bulkLimit, parseBulkIds } from "./bulk.js";
import { copy } from "./copy/index.js";
import { fail, ok } from "./parse.js";

const id = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
const upTo = (count: number) => Array.from({ length: count }, (_, n) => id(n));
const mixedCase = "ABCDEF00-0000-4000-8000-000000000000";

test("the ids come back lowercase, each once, in the order sent", () => {
  expect(parseBulkIds({ ids: [id(2), mixedCase, id(1), mixedCase.toLowerCase(), id(2)] })).toEqual(ok([id(2), mixedCase.toLowerCase(), id(1)]));
});

test("the limit counts each record once", () => {
  expect(parseBulkIds({ ids: [...upTo(bulkLimit), id(0)] })).toEqual(ok(upTo(bulkLimit)));
});

test.each([
  ["no records", []],
  ["more records than the limit", upTo(bulkLimit + 1)],
])("%s is refused with the limit", (_name, ids) => {
  expect(parseBulkIds({ ids })).toEqual(fail(copy.lists.bulk.limitError(bulkLimit)));
});

test.each([
  ["no body", undefined],
  ["a body that is a list", [id(1)]],
  ["no ids", {}],
  ["ids that are not a list", { ids: id(1) }],
  ["an id that is not a record id", { ids: [id(1), "acme"] }],
  ["an id that is not text", { ids: [1] }],
])("%s is refused as not a list of record ids", (_name, body) => {
  expect(parseBulkIds(body)).toEqual(fail(copy.lists.bulk.idsError));
});
