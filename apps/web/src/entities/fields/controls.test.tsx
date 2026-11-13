import { render, screen } from "@testing-library/react";
import { expect, test } from "vitest";
import { EmailControl, TextControl, UrlControl } from "./controls";

const noop = () => {};

test("an email field asks for the email keyboard and no autofill", () => {
  render(<EmailControl id="email" name="organizations-email" field={{ key: "email", label: "Email", kind: "email" }} value={null} invalid={false} onChange={noop} />);
  const input = screen.getByRole("textbox");
  expect(input.getAttribute("type")).toBe("email");
  expect(input.getAttribute("inputmode")).toBe("email");
  expect(input.getAttribute("autocomplete")).toBe("off");
  expect(input.getAttribute("autocapitalize")).toBe("none");
  expect(input.getAttribute("spellcheck")).toBe("false");
});

test("a website field asks for the url keyboard and no autofill", () => {
  render(<UrlControl id="site" name="organizations-website" field={{ key: "website", label: "Website", kind: "url" }} value={null} invalid={false} onChange={noop} />);
  const input = screen.getByRole("textbox");
  expect(input.getAttribute("type")).toBe("url");
  expect(input.getAttribute("autocomplete")).toBe("off");
  expect(input.getAttribute("autocorrect")).toBe("off");
});

test("a text field turns autofill off", () => {
  render(<TextControl id="name" name="organizations-name" field={{ key: "name", label: "Name", kind: "text" }} value={null} invalid={false} onChange={noop} />);
  expect(screen.getByRole("textbox").getAttribute("autocomplete")).toBe("off");
});

test("a website's open button sits after its box, not inside it", () => {
  render(<UrlControl id="site" name="organizations-website" field={{ key: "website", label: "Website", kind: "url" }} value="https://acme.com" invalid={false} onChange={noop} />);
  const open = screen.getByRole("link", { name: "Open Website" });
  expect(screen.getByRole("textbox").nextElementSibling).toBe(open);
});
