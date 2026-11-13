/// <reference types="node" />
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";

const stylesheet = readFileSync(`${import.meta.dirname}/../index.css`, "utf8");
const darkBlock = stylesheet.slice(stylesheet.indexOf("\n.dark {"), stylesheet.indexOf("\n}\n", stylesheet.indexOf("\n.dark {")));

function darkHex(token: string): string {
  const match = darkBlock.match(new RegExp(`^\\s*--${token}:\\s*(#[0-9a-f]{6})\\s*;`, "m"));
  if (!match?.[1]) throw new Error(`--${token} is not a hex value in the dark block`);
  return match[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

test("dark faint text holds 4.5:1 on every solid surface it sits on", () => {
  for (const surface of ["background", "card", "popover", "sidebar", "surface-2"]) {
    expect(contrast(darkHex("faint"), darkHex(surface)), surface).toBeGreaterThanOrEqual(4.5);
  }
});

test("dark faint text stays dimmer than muted text", () => {
  expect(luminance(darkHex("faint"))).toBeLessThan(luminance(darkHex("muted-foreground")));
});
