import { expect, test } from "vitest";
import { bareUrl, linkLabel } from "./href";

test("a web address shows its host without www., scheme or path", () => {
  expect(linkLabel("https://www.experis.co.il/jobs/123?x=1")).toBe("experis.co.il");
  expect(linkLabel("http://acme.com")).toBe("acme.com");
});

test("a value that is no address shows as typed, minus scheme and www.", () => {
  expect(linkLabel("www.acme.com/")).toBe("acme.com");
  expect(linkLabel("not a url")).toBe("not a url");
});

test("a bare web address drops scheme, www. and a trailing slash but keeps its path", () => {
  expect(bareUrl("https://www.linkedin.com/company/halcyon/")).toBe("linkedin.com/company/halcyon");
  expect(bareUrl("https://halcyon.dev")).toBe("halcyon.dev");
});

test("a link on a shared host shows its last path segment, any other its host", () => {
  expect(linkLabel("https://www.linkedin.com/company/astermobility-example/")).toBe("astermobility-example");
  expect(linkLabel("https://linkedin.com")).toBe("linkedin.com");
  expect(linkLabel("https://acme.com/about")).toBe("acme.com");
  expect(linkLabel("https://www.linkedin.com/in/jane-doe?utm=x")).toBe("jane-doe");
  expect(linkLabel("https://linkedin.com/company/halcyon/about/")).toBe("halcyon");
  expect(linkLabel("https://github.com/halcyon")).toBe("halcyon");
  expect(linkLabel("https://linkedin.com/in/j%C3%A4ne")).toBe("jäne");
});
