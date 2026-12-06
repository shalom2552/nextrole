import { parse } from "@babel/parser";
import { expect, test } from "vitest";

interface Entry {
  name: string;
  isDirectory(): boolean;
}
const nodeFs = "node:fs";
const fs: {
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { withFileTypes: true }): Entry[];
} = await import(nodeFs);

const root = new URL("../../../", import.meta.url);
const skippedDirs = new Set(["node_modules", ".git", "dist", "dev-dist", "coverage", "backups", ".browser", "docs", "wiki", "drizzle"]);
const hashFiles = /(\.(sh|ya?ml)|\/(start|Dockerfile|\.dockerignore|\.gitignore|\.env\.example))$/;
const toolDirective = /^(@ts-expect-error|biome-ignore|\/ <reference|shellcheck)/;

function files(dir = ""): string[] {
  return fs.readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((entry) => {
    if (!entry.isDirectory()) return [dir + entry.name];
    return skippedDirs.has(entry.name) ? [] : files(`${dir}${entry.name}/`);
  });
}

const lineOf = (source: string, index: number) => source.slice(0, index).split("\n").length;

function scriptComments(file: string, source: string) {
  const plugins = file.endsWith(".mjs") ? [] : file.endsWith("x") ? (["typescript", "jsx"] as const) : (["typescript"] as const);
  const { comments } = parse(source, { sourceType: "module", plugins: [...plugins] });
  return (comments ?? []).map((comment) => ({ line: comment.loc?.start.line ?? 0, text: comment.value }));
}

function cssComments(source: string) {
  const found: { line: number; text: string }[] = [];
  const pattern = /"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\*([\s\S]*?)\*\//g;
  for (const match of source.matchAll(pattern)) {
    if (match[1] !== undefined) found.push({ line: lineOf(source, match.index), text: match[1] });
  }
  return found;
}

function lineComments(source: string, start: RegExp) {
  return source.split("\n").flatMap((line, index) => {
    const match = start.exec(line);
    return match ? [{ line: index + 1, text: line.slice(match[0].length) }] : [];
  });
}

function commentsIn(file: string, source: string) {
  if (/\.(ts|tsx|mjs)$/.test(file)) return scriptComments(file, source);
  if (file.endsWith(".css")) return cssComments(source);
  if (file.endsWith(".html")) return lineComments(source, /^.*<!--/);
  if (file.endsWith(".json") && file !== "package-lock.json") return lineComments(source, /^\s*\/[/*]/);
  if (hashFiles.test(`/${file}`)) return lineComments(source, /^\s*#(?!!)/);
  return [];
}

test("the code holds no comments, only tool directives", () => {
  const found = files().flatMap((file) =>
    commentsIn(file, fs.readFileSync(new URL(file, root), "utf8"))
      .filter((comment) => !toolDirective.test(comment.text.trim()))
      .map((comment) => `${file}:${comment.line}`),
  );
  expect(found, "Delete these comments. A reason the code cannot show goes in the wiki (AGENTS.md, Code).").toEqual([]);
}, 30_000);
