import { expect, test } from "vitest";
import { bareUrl, hostname } from "./href";

test("a web address shows its host without www., scheme or path", () => {
  expect(hostname("https://www.experis.co.il/jobs/123?x=1")).toBe("experis.co.il");
  expect(hostname("http://acme.com")).toBe("acme.com");
});

test("a value that is no address shows as typed, minus scheme and www.", () => {
  expect(hostname("www.acme.com/")).toBe("acme.com");
  expect(hostname("not a url")).toBe("not a url");
});

test("a bare web address drops scheme, www. and a trailing slash but keeps its path", () => {
  expect(bareUrl("https://www.linkedin.com/company/halcyon/")).toBe("linkedin.com/company/halcyon");
  expect(bareUrl("https://halcyon.dev")).toBe("halcyon.dev");
});
