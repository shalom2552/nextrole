import { expect, test } from "vitest";
import { cleanText, storableText } from "./parse.js";

const lone = String.fromCharCode(0xd83d);

test("storable text drops NUL and turns a lone surrogate half into U+FFFD, keeping whole pairs", () => {
  expect(storableText(`a${String.fromCharCode(0)}b`)).toBe("ab");
  expect(storableText(`cut ${lone}`)).toBe("cut �");
  expect(storableText(`${String.fromCharCode(0xdc00)}x`)).toBe("�x");
  expect(storableText("smile 😀")).toBe("smile 😀");
  expect(cleanText(` ${lone} `)).toBe("�");
});
