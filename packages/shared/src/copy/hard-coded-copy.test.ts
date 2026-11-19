// Every string a user sees or hears lives in this folder. This test finds text written anywhere else: user-facing
// literals in source, test files that type out catalog text, and catalog text that breaks a mechanical style rule.
//
// Each check reports until it is strict. `strict` below is the switch: `true` makes the whole check fail on any hit, a
// list of path prefixes makes only those folders or files fail, so a batch that moved its folders can prove them clean.
//
// What it cannot see: words built from code-looking fragments ("on", "field" joined into a sentence), text from data
// (option, starter and saved view names already stored), text from browsers and libraries, SQL seeds, Intl output, a
// test that pins part of a sentence or a sentence from a catalog function, and whether the words are good or fit.
import { parse } from "@babel/parser";
import { describe, expect, test } from "vitest";
import { copy } from "./index.js";

// Prefixes are paths from the repo root, such as "apps/web/src/lists/" or "packages/shared/src/bulk.ts".
const strict: Record<"hardCoded" | "testLiterals" | "catalogStyle", boolean | string[]> = {
  hardCoded: true,
  testLiterals: true,
  catalogStyle: true,
};

// Text that stays typed out, in source or a test, each with its reason.
const allowed: { file: string; text: string; why: string }[] = [
  { file: "apps/web/vite.config.ts", text: "NextRole", why: "the PWA manifest name; the app name test below keeps it equal to the catalog" },
  { file: "packages/shared/src/lists/filters.ts", text: "Date", why: "a field definition that only parses a filter day; its label is never shown" },
  { file: "apps/web/src/option-lists/PalettePicker.test.tsx", text: "Red", why: "a stored color name from the fake api's palette, not the accent color setting" },
];
const isAllowed = (hit: Hit) => allowed.some((entry) => entry.file === hit.file && entry.text === hit.text);

// This package has no Node types: a specifier in a variable keeps TypeScript from looking for them, and these two lines
// say the little the test uses. (Vite's import.meta.glob also reads files, but took several times longer.)
const nodeFs = "node:fs";
const fs: {
  readFileSync(path: URL, encoding: "utf8"): string;
  readdirSync(path: URL, options: { recursive: true }): string[];
} = await import(nodeFs);
const root = new URL("../../../../", import.meta.url);
const roots = ["apps/web/src", "apps/api/src", "packages/shared/src"];
const extraFiles = ["apps/web/vite.config.ts"];
const catalogDir = "packages/shared/src/copy/";
const skipDir = /^apps\/web\/src\/components\/ui\/|^packages\/shared\/src\/copy\//;
const notSource = /\.test\.|test-|fake-api|fixtures|\/seed\/|\.d\.ts$|drizzle\.config/;

// Babel's own node types live in @babel/types; this is the little the scan reads.
interface Node {
  type: string;
  start?: number | null;
  end?: number | null;
  loc?: { start: { line: number } } | null;
  [key: string]: unknown;
}
interface Hit {
  file: string;
  line: number;
  kind: string;
  text: string;
}

const isNode = (value: unknown): value is Node => typeof value === "object" && value !== null && typeof (value as Node).type === "string";
const sub = (node: Node, key: string): Node | undefined => (isNode(node[key]) ? node[key] : undefined);
const skipKeys = new Set(["loc", "start", "end", "extra", "comments", "leadingComments", "trailingComments", "innerComments", "range", "errors", "tokens"]);
function children(node: Node): Node[] {
  const out: Node[] = [];
  for (const key in node) {
    if (skipKeys.has(key)) continue;
    const value = node[key];
    if (Array.isArray(value)) out.push(...value.filter(isNode));
    else if (isNode(value)) out.push(value);
  }
  return out;
}
function parseFile(file: string, source: string): Node {
  return parse(source, { sourceType: "module", plugins: file.endsWith("x") ? ["typescript", "jsx"] : ["typescript"] }) as unknown as Node;
}
function walkAll(node: Node, visit: (node: Node, stack: Node[]) => boolean, stack: Node[] = []) {
  if (!visit(node, stack)) return;
  stack.push(node);
  for (const child of children(node)) walkAll(child, visit, stack);
  stack.pop();
}

// Ported from the scout's extractor (TypeScript compiler API) to Babel; the shape rules are unchanged.
const visibleAttrs: Record<string, string> = {
  "aria-label": "aria-label",
  "aria-description": "aria-label",
  "aria-valuetext": "aria-label",
  "aria-roledescription": "aria-label",
  placeholder: "placeholder",
  title: "title",
  documentTitle: "document title",
  errorTitle: "error",
  description: "description",
  tooltip: "tooltip",
  tip: "tooltip",
  hint: "hint",
  help: "hint",
  label: "label",
  addLabel: "button",
  confirmLabel: "button",
  cancelLabel: "button",
  keepLabel: "button",
  body: "confirm",
  fallback: "error",
  empty: "empty state",
  emptyText: "empty state",
  message: "error",
  error: "error",
  alt: "label",
  srLabel: "aria-label",
  heading: "title",
  question: "confirm",
};
const visibleKeys: Record<string, string> = {
  ...visibleAttrs,
  singular: "label",
  plural: "label",
  why: "description",
  header: "label",
  errorToast: "toast",
  toastLabel: "toast",
  name: "label",
  short_name: "default data",
  text: "other",
  subtitle: "label",
  oneLine: "label",
  refetched: "other",
  failed: "error",
  unit: "label",
  note: "hint",
  new: "default data",
  options: "default data",
};
const codeAttrs = new Set(
  "className class id key to href type variant size side align role htmlFor name autoComplete inputMode enterKeyHint layout mode orientation dir rel target src lang method pattern form value defaultValue accept sideOffset collisionPadding asChild data-slot position direction loop modal shouldScaleBackground theme icon slug edge tone".split(
    " ",
  ),
);
const codeKeys = new Set(
  "slug key id className type variant size kind list path to href queryKey icon side align method url mode layout source target field column sort direction dark light color table role events op condition sql code constraint status entityType display background_color theme_color start_url scope purpose sizes src orientation lang registerType base outDir include exclude environment provider dialect schema out env".split(
    " ",
  ),
);
const codeAria =
  /^aria-(controls|describedby|labelledby|hidden|live|current|haspopup|expanded|selected|checked|pressed|invalid|disabled|modal|orientation|sort|autocomplete|activedescendant|owns|atomic|relevant|busy|level|multiselectable|readonly|required|valuemin|valuemax|valuenow|colcount|rowcount|colindex|rowindex|setsize|posinset|errormessage|keyshortcuts)$/;
const codeCalls =
  /^(cn|clsx|cva|twMerge|require|import|querySelector|querySelectorAll|closest|matches|getElementById|addEventListener|removeEventListener|getAttribute|setAttribute|hasAttribute|removeAttribute|getPropertyValue|setProperty|matchMedia|useBelow|startsWith|endsWith|includes|split|join|replace|replaceAll|indexOf|padStart|localeCompare|sql|raw|eq|getItem|setItem|removeItem|has|get|set|delete|on|off|emit|log|warn|error|info|debug|toBe|toEqual|Symbol|createContext|keyPath|pgTable|text|uuid|integer|boolean|timestamp|jsonb|doublePrecision|date|index|uniqueIndex|foreignKey|check|primaryKey|unique|references|pgEnum|varchar|serial|customType|stringify|parse|fetch|route|register|decorate|header|hasHeader|addHook|code|type|send|inject|postMessage|dispatchEvent|CustomEvent|Event|KeyboardEvent|createElement|lazy|test|expect|describe|it|matchesKey|withKey|isKey|keyIs|sortBy|groupBy|at|search|navigate|useNavigate|useSearch|createRoute|createRootRoute|createFileRoute|toLocaleString|toLocaleDateString|toLocaleTimeString|Intl|DateTimeFormat|NumberFormat|RelativeTimeFormat|PluralRules|ListFormat|format|formatToParts)$/;
const kindByCall: Record<string, string> = {
  toast: "toast",
  "toast.error": "toast",
  "toast.success": "toast",
  "toast.message": "toast",
  showErrorToast: "toast",
  Refusal: "server message",
  fail: "error",
  failFields: "error",
  tooLong: "error",
  record: "toast",
};
const kindByTag: Record<string, string> = {
  Button: "button",
  button: "button",
  IconButton: "button",
  DropdownMenuItem: "button",
  MenuItem: "button",
  AddButton: "button",
  ActionButton: "button",
  AlertDialogAction: "button",
  AlertDialogCancel: "button",
  Link: "button",
  a: "button",
  DialogTitle: "title",
  SheetTitle: "title",
  DrawerTitle: "title",
  AlertDialogTitle: "title",
  h1: "title",
  h2: "title",
  h3: "title",
  CardTitle: "title",
  DialogDescription: "description",
  AlertDialogDescription: "confirm",
  DrawerDescription: "description",
  SheetDescription: "description",
  p: "description",
  Label: "label",
  label: "label",
  th: "label",
  TableHead: "label",
  TooltipContent: "tooltip",
  EmptyState: "empty state",
  ErrorText: "error",
  ConfirmDialog: "confirm",
  title: "document title",
};
// TypeScript nodes that hold values; every other TS node is a type, and a string in a type is never shown.
const tsValues = new Set([
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSNonNullExpression",
  "TSTypeAssertion",
  "TSInstantiationExpression",
  "TSEnumDeclaration",
  "TSEnumBody",
  "TSEnumMember",
  "TSModuleDeclaration",
  "TSModuleBlock",
  "TSExportAssignment",
  "TSParameterProperty",
]);
const passThrough = new Set(["ConditionalExpression", "BinaryExpression", "LogicalExpression", "TSAsExpression", "TSSatisfiesExpression"]);
const comparisons = new Set(["===", "!==", "==", "!=", "in"]);
const builtIns = /^(Error|TypeError|RangeError|RegExp|URL|URLSearchParams|Date)$/;

const looksLikeClasses = (s: string) => {
  if (/[.?!…:]$/.test(s.trim()) || /^[A-Z]/.test(s.trim())) return false;
  const tokens = s.trim().split(/\s+/);
  return (
    tokens.some((t) => /[-:[\]/]/.test(t) && /^[!a-z0-9\-:[\]/.@%()&>_*=#,~'"]+$/i.test(t) && !/[A-Z]/.test(t[0] ?? "")) &&
    tokens.every((t) => /^[!a-z0-9\-:[\]/.@%()&>_*=#,~'"+]+$/.test(t))
  );
};
const looksLikeCode = (s: string) =>
  !/[A-Za-z]/.test(s) ||
  /^[a-z][a-zA-Z0-9]*$/.test(s) ||
  /^[a-z0-9_.:/@#?=&-]+$/.test(s) ||
  /^[A-Z][A-Z0-9_]+$/.test(s) ||
  /^(\/|\.\/|\.\.\/|@\/|https?:|mailto:|data:|#|\[|\(|--|var\(|calc\()/.test(s) ||
  /^(SELECT|INSERT|UPDATE|DELETE|WITH|CREATE|ALTER|DROP|SET|LOCK|BEGIN|COMMIT)\b/.test(s) ||
  /^[A-Z][a-zA-Z]*Error$/.test(s) ||
  /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)$/.test(s) ||
  /^[\w-]+\/[\w.+-]+$/.test(s) ||
  /^[\w.-]+\.(ts|tsx|js|css|svg|png|json|html|sql)$/.test(s) ||
  /^\d/.test(s) ||
  /^[a-z]{2}-[A-Z]{2}$/.test(s) ||
  /^(oklch|rgb|hsl)\(|\*\*|\{ts|^\*\.|^~|^\$/.test(s) ||
  /^(no key update|key share|set null|for update|no action|cascade)$/.test(s) ||
  looksLikeClasses(s);
// Known non-text that slips past the shape rules: CSS, media queries, route params, globs, cookie strings.
const dropText = /^(use client|\(width <.*|\$id|~none|en-US)$|^(h-|group |flex |grid )|path=\/|\.test\.\{?|oklch\(/;
const own = (map: Record<string, string>, key: string) => (Object.hasOwn(map, key) ? map[key] : undefined);
const clean = (s: string) => s.replace(/\s+/g, " ").trim();

function byText(t: string) {
  if (/^(Couldn['’]t|Can['’]t|Something went wrong|You're offline|The server|Not saved)/.test(t)) return "error";
  if (/(must be|is required|can['’]t be|must name|Pick a|Enter a|Choose |at most|Unknown |already|exists|was deleted|were (added|deleted)|Reload)/.test(t)) return "error";
  if (/^No .*(yet|matches|options)/.test(t)) return "empty state";
  return null;
}

// The strings a user can see or hear in one source file, with a guess at what each is.
function scan(file: string, source: string): Hit[] {
  const text = (node: Node | undefined) => (node ? source.slice(node.start ?? 0, node.end ?? 0) : "");
  const nameOf = (node: Node | undefined) => (node?.type === "Identifier" ? String(node.name) : text(node));
  const tagKind = (element: Node) => own(kindByTag, text(sub(sub(element, "openingElement") ?? element, "name")));
  const hits: Hit[] = [];
  const add = (node: Node, kind: string, value: string) => {
    if (dropText.test(clean(value))) return;
    hits.push({ file, line: node.loc?.start.line ?? 0, kind, text: clean(value) });
  };

  function calleeName(callee: Node | undefined): string {
    if (!callee) return "";
    if (callee.type === "Identifier") return String(callee.name);
    if (callee.type === "Import") return "import";
    if ((callee.type === "MemberExpression" || callee.type === "OptionalMemberExpression") && !callee.computed) {
      const object = sub(callee, "object");
      const left =
        object?.type === "Identifier" ? String(object.name) : object?.type === "MemberExpression" ? nameOf(sub(object, "property")) : "";
      const right = nameOf(sub(callee, "property"));
      return ["toast", "console", "changeLabel", "moveLabel"].includes(left) ? `${left}.${right}` : right;
    }
    return "";
  }
  function propName(property: Node): string {
    if (property.computed) return "";
    const key = sub(property, "key");
    if (key?.type === "Identifier") return String(key.name);
    if (key?.type === "StringLiteral" || key?.type === "NumericLiteral") return String(key.value);
    return "";
  }
  function inLabelMap(stack: Node[], from: number) {
    for (let i = from; i >= 0; i--) {
      const p = stack[i];
      if (p?.type === "VariableDeclarator") return /label|text|title|message|copy|word/i.test(nameOf(sub(p, "id")));
    }
    return false;
  }

  // Walks up from a string to decide whether the user can see it, and as what.
  function classify(node: Node, stack: Node[]): string | null {
    let kind: string | null = null;
    let child = node;
    let direct = true;
    for (let i = stack.length - 1; i >= 0; i--) {
      const p = stack[i] as Node;
      if (!(child === node || passThrough.has(child.type))) direct = false;
      if (p.type === "ImportDeclaration" || p.type === "ExportAllDeclaration" || (p.type === "ExportNamedDeclaration" && p.source === child)) return null;
      if (p.type.startsWith("TS") && !tsValues.has(p.type)) return null;
      if ((p.type === "MemberExpression" || p.type === "OptionalMemberExpression") && p.computed && p.property === child) return null;
      if (/^(ObjectProperty|ObjectMethod|ClassProperty|ClassMethod)$/.test(p.type) && p.key === child) return null;
      if (p.type === "SwitchCase" && p.test === child) return null;
      if (p.type === "BinaryExpression" && comparisons.has(String(p.operator))) return null;
      if (p.type === "TaggedTemplateExpression") return null;
      if (p.type === "ExpressionStatement" && p.expression === node) return null;
      if (p.type === "NewExpression" && builtIns.test(text(sub(p, "callee")))) return null;
      if (p.type === "ThrowStatement") kind ??= "error";
      if (p.type === "JSXAttribute") {
        const name = text(sub(p, "name"));
        if (codeAttrs.has(name) || name.startsWith("data-") || name.startsWith("on") || codeAria.test(name)) return null;
        return kind ?? own(visibleAttrs, name) ?? "other";
      }
      if (p.type === "ObjectProperty" && p.value === child) {
        const key = propName(p);
        if (direct && codeKeys.has(key) && !/\s/.test(text(node)) && !inLabelMap(stack, i - 1)) return null;
        kind ??= own(visibleKeys, key) ?? null;
      }
      if (p.type === "CallExpression" || p.type === "OptionalCallExpression" || p.type === "NewExpression") {
        const name = calleeName(sub(p, "callee"));
        const args = Array.isArray(p.arguments) ? p.arguments : [];
        if (name.startsWith("console.")) return null;
        if (codeCalls.test(name) && child === node && args.includes(child) && !own(kindByCall, name)) return null;
        kind ??= own(kindByCall, name) ?? null;
        if (name.startsWith("changeLabel.") || name.startsWith("moveLabel.")) kind ??= "toast";
      }
      if (p.type === "JSXElement") kind ??= tagKind(p) ?? null;
      if (p.type === "AssignmentExpression" && p.operator === "=" && text(sub(p, "left")) === "document.title") return "document title";
      if (p.type === "FunctionDeclaration" || p.type === "VariableDeclarator") {
        const name = nameOf(sub(p, "id"));
        if (/confirm|question/i.test(name)) kind ??= "confirm";
        if (/empty/i.test(name)) kind ??= "empty state";
        if (/(error|message|refus|invalid|taken|gone|required)/i.test(name)) kind ??= "error";
        if (/(hint|help)/i.test(name)) kind ??= "hint";
        if (/\btoast/i.test(name)) kind ??= "toast";
      }
      child = p;
    }
    if (file.endsWith("starter-fields.ts")) kind = "default data";
    if (file.endsWith("change-labels.ts") && (kind === null || kind === "other")) kind = "toast";
    if (kind === null || kind === "other") kind = byText(text(node).replace(/^[`"']|[`"']$/g, "")) ?? kind;
    if (file.startsWith("apps/api/")) return kind === "toast" ? kind : "server message";
    return kind ?? "other";
  }

  const visit = (node: Node, stack: Node[]): boolean => {
    if (node.type === "JSXText") {
      const value = clean(String(node.value));
      if (/[A-Za-z]/.test(value)) {
        add(node, stack.filter((p) => p.type === "JSXElement").map(tagKind).findLast(Boolean) ?? "label", value);
      }
      return false;
    }
    if (node.type === "StringLiteral" || node.type === "TemplateLiteral") {
      if (node.type === "TemplateLiteral" && stack.at(-1)?.type === "TaggedTemplateExpression") return false;
      const quasis = node.type === "TemplateLiteral" ? (node.quasis as { value: { cooked?: string | null; raw: string } }[]).map((q) => q.value.cooked ?? q.value.raw) : [];
      const expressions = node.type === "TemplateLiteral" ? (node.expressions as Node[]) : [];
      const hasExpressions = expressions.length > 0;
      const value = node.type === "StringLiteral" ? String(node.value) : hasExpressions ? text(node).slice(1, -1) : (quasis[0] ?? "");
      const literal = hasExpressions ? (quasis[0] ?? "") + quasis.slice(1).join(" ") : value;
      const kind = classify(node, stack);
      const code = hasExpressions
        ? !/\s/.test(quasis.join("")) || looksLikeClasses(clean(literal)) || /^[/?&#=]|[=&]\$|\/\$/.test(value)
        : looksLikeCode(clean(literal));
      if (kind && !code && /[A-Za-z]{2}/.test(literal)) add(node, kind, value);
      stack.push(node);
      for (const expression of expressions) walkAll(expression, visit, stack);
      stack.pop();
      return false;
    }
    return true;
  };
  walkAll(parseFile(file, source), visit);
  return hits;
}

// Fixed catalog strings a test might type out. Starter names are left out: tests use them as fixture data.
function fixedCopy(): Set<string> {
  const out = new Set<string>();
  const collect = (value: unknown) => {
    if (typeof value === "string") {
      if (/[A-Za-z]{2}/.test(value) && !looksLikeCode(value)) out.add(value);
    } else if (typeof value === "object" && value !== null) Object.values(value).forEach(collect);
  };
  const { starter: _, ...rest } = copy;
  collect(rest);
  return out;
}

// Calls that find or check text on the screen; a literal anywhere in their arguments is read as shown text.
const screenCalls = /^((get|find|query)(All)?By\w+|toHaveTextContent|toHaveAccessibleName|toHaveAccessibleDescription|toHaveAccessibleErrorMessage)$/;
const matchers = /^(toBe|toEqual|toStrictEqual|toContain|toMatch|toMatchObject|toThrow|toThrowError)$/;
const messageKeys = /^(message|error)$/;

// A one-word literal ("Name", "Red") is usually fixture data that happens to equal a catalog word, so it counts only
// where the test reads it off the screen or out of a server message.
function readsText(file: string, source: string, node: Node, stack: Node[]): boolean {
  const text = (n: Node | undefined) => (n ? source.slice(n.start ?? 0, n.end ?? 0) : "");
  let child = node;
  for (let i = stack.length - 1; i >= 0; i--) {
    const p = stack[i] as Node;
    if (p.type === "ObjectProperty" && p.value === child && messageKeys.test(String(sub(p, "key")?.name ?? sub(p, "key")?.value))) return true;
    if ((p.type === "CallExpression" || p.type === "OptionalCallExpression") && p.callee !== child) {
      const callee = sub(p, "callee");
      const name = callee?.type === "Identifier" ? String(callee.name) : String(sub(callee ?? p, "property")?.name ?? "");
      if (screenCalls.test(name)) return true;
      if (matchers.test(name) && file.startsWith("apps/api/") && /\bexpect\([\s\S]*\b(message|error)\b/.test(text(callee))) return true;
    }
    child = p;
  }
  return false;
}

// Literals in a test file equal to a fixed catalog string, regexes too (`/^cancel$/i` types out "Cancel"). Two or more
// words count anywhere; one word counts where the test reads it as shown text, unless the test also writes that word
// itself, outside any read: then it reads back its own fixture (a SegmentedControl given "On" and "Off"). Text passed
// into a catalog function is the caller's data (`removeChip("Stage")` names a field), never a hit.
function testLiterals(file: string, source: string, catalog: Set<string>): Hit[] {
  const lower = new Map([...catalog].map((s) => [s.toLowerCase(), s]));
  const found: (Hit & { counts: boolean })[] = [];
  const written = new Set<string>();
  const note = (text: string, node: Node, stack: Node[]) => {
    const call = stack.at(-1);
    if (call?.type === "CallExpression" && call.callee !== node && /^copy\./.test(source.slice(sub(call, "callee")?.start ?? 0, sub(call, "callee")?.end ?? 0))) return;
    const words = /\S\s+\S/.test(text.trim());
    const reads = !words && readsText(file, source, node, stack);
    if (!words && !reads) written.add(text);
    found.push({ file, line: node.loc?.start.line ?? 0, kind: "test", text, counts: words || reads });
  };
  walkAll(parseFile(file, source), (node, stack) => {
    let value: string | undefined;
    if (node.type === "StringLiteral") value = String(node.value);
    else if (node.type === "JSXText") value = clean(String(node.value));
    else if (node.type === "TemplateLiteral" && (node.expressions as Node[]).length === 0)
      value = (node.quasis as { value: { cooked?: string | null } }[])[0]?.value.cooked ?? undefined;
    else if (node.type === "RegExpLiteral") {
      const pattern = String(node.pattern)
        .replace(/^\^|\$$/g, "")
        .replace(/\\(.)/g, "$1");
      const match = String(node.flags).includes("i") ? lower.get(pattern.toLowerCase()) : catalog.has(pattern) ? pattern : undefined;
      if (match) note(match, node, stack);
      return false;
    }
    if (value !== undefined && catalog.has(value)) note(value, node, stack);
    return true;
  });
  return found.filter((hit) => hit.counts && !written.has(hit.text)).map(({ counts: _, ...hit }) => hit);
}

// The catalog's mechanical style rules, on every literal in a catalog source file.
function catalogStyle(file: string, source: string): Hit[] {
  const rules: [string, RegExp][] = [
    ["straight quote", /['"]/],
    ["three dots", /\.\.\./],
    ["banned word", /\b(we|please|sorry|oops|successfully|invalid|cannot)\b/i],
    ["banned mark", /[—!;]/],
  ];
  const hits: Hit[] = [];
  walkAll(parseFile(file, source), (node, stack) => {
    const parent = stack.at(-1);
    if (parent && (parent.source === node || (parent.type === "ObjectProperty" && parent.key === node))) return false;
    const value =
      node.type === "StringLiteral" ? String(node.value) : node.type === "TemplateElement" ? ((node.value as { cooked?: string | null }).cooked ?? "") : null;
    if (value === null) return true;
    for (const [rule, pattern] of rules) if (pattern.test(value)) hits.push({ file, line: node.loc?.start.line ?? 0, kind: rule, text: value });
    return false;
  });
  return hits;
}

const read = (file: string) => fs.readFileSync(new URL(file, root), "utf8");
const allFiles = roots.flatMap((dir) =>
  fs
    .readdirSync(new URL(dir, root), { recursive: true })
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => `${dir}/${name}`),
);
const isStrict = (setting: boolean | string[], file: string) => setting === true || (Array.isArray(setting) && setting.some((prefix) => file.startsWith(prefix)));

// Each fixed catalog string with the first key that holds it, to name in a failure.
function catalogKeys(): Map<string, string> {
  const out = new Map<string, string>();
  const collect = (value: unknown, path: string) => {
    if (typeof value === "string") {
      if (!out.has(value)) out.set(value, path);
    } else if (typeof value === "object" && value !== null) for (const [key, v] of Object.entries(value)) collect(v, `${path}.${key}`);
  };
  const { starter: _, ...rest } = copy;
  collect(rest, "copy");
  return out;
}

// Report mode prints a count; a strict check fails with each of its hits once, at most 40 of them.
function judge(check: keyof typeof strict, title: string, hits: Hit[]) {
  const failing = hits.filter((hit) => isStrict(strict[check], hit.file));
  if (hits.length > failing.length) console.log(`${title}: ${hits.length - failing.length} (report only)`);
  if (failing.length === 0) return;
  const keys = catalogKeys();
  const lines = failing.slice(0, 40).map((hit) => {
    const key = keys.get(hit.text);
    return `${hit.file}:${hit.line}  ${JSON.stringify(hit.text)}  -> ${key ?? (hit.kind === "test" ? "use the key" : `move to the catalog (${hit.kind})`)}`;
  });
  if (failing.length > 40) lines.push(`and ${failing.length - 40} more`);
  throw new Error(`${title}: ${failing.length}\n${lines.join("\n")}`);
}

describe("the scan finds", () => {
  const texts = (file: string, source: string) => scan(file, source).map((hit) => hit.text);

  test("JSX text", () => {
    expect(texts("apps/web/src/x/Empty.tsx", "export const Empty = () => <p>Nothing here yet.</p>;")).toEqual(["Nothing here yet."]);
  });
  test("a string prop", () => {
    expect(texts("apps/web/src/x/Close.tsx", `export const Close = () => <Button aria-label="Close panel" />;`)).toEqual(["Close panel"]);
  });
  test("a toast", () => {
    expect(scan("apps/web/src/x/move.ts", `toast.error("Couldn't move the record.");`)).toMatchObject([{ kind: "toast", text: "Couldn't move the record." }]);
  });
  test("an api message", () => {
    expect(scan("apps/api/src/x/routes.ts", `throw new Refusal(409, "That name is taken.");`)).toMatchObject([
      { kind: "server message", text: "That name is taken." },
    ]);
  });
  test("a template with values", () => {
    expect(texts("apps/web/src/x/count.ts", `const label = \`\${n} records selected\`;`)).toEqual([`\${n} records selected`]);
  });
  test("the manifest's names through a constant or a catalog key", () => {
    const source = `const appName = "NextRole"; VitePWA({ manifest: { name: appName, short_name: copy.common.save, display: "standalone" } });`;
    expect(manifestNames(source)).toEqual({ name: "NextRole", short_name: copy.common.save });
  });
  test("nothing in code: classes, imports, keys, comparisons, catalog reads", () => {
    const source = `import { copy } from "@nextrole/shared";
      export const A = ({ kind }: { kind: "Ready" | "Done" }) =>
        kind === "Done" ? <div className="flex gap-2" data-state="open" role="status">{copy.common.save}</div> : null;
      const routes = { "Big Name": 1, path: "/lists/$id" };`;
    expect(texts("apps/web/src/x/A.tsx", source)).toEqual([]);
  });
  test("a test that types out catalog text", () => {
    const source = `screen.getByRole("button", { name: "Cancel" }); screen.getByText(/^more actions$/i); render(<p>Acme</p>);`;
    expect(testLiterals("apps/web/src/x/A.test.tsx", source, fixedCopy()).map((hit) => hit.text)).toEqual(["Cancel", "More Actions"]);
  });
  test("a test literal of two words, or of one word read off the screen or a server message", () => {
    const catalog = new Set(["Name", "Red", "Delete", "Not found.", "Title taken."]);
    const web = `const field = { label: "Name" }; expect(screen.getByText("Not found.")).toBeVisible();
      await user.click(within(row).getByRole("button", { name: "Delete" })); expect(cell).toHaveTextContent("Red");`;
    expect(testLiterals("apps/web/src/x/A.test.tsx", web, catalog).map((hit) => hit.text)).toEqual(["Not found.", "Delete", "Red"]);
    const api = `expect(response.json().message).toBe("Delete"); expect(response.json()).toEqual({ message: "Name" }); seed({ label: "Red" });`;
    expect(testLiterals("apps/api/src/x/routes.test.ts", api, catalog).map((hit) => hit.text)).toEqual(["Delete", "Name"]);
    const fixture = `render(<Segmented options={["Red", "Delete"]} />); screen.getByRole("radio", { name: "Red" }); screen.getByText("Delete");`;
    expect(testLiterals("apps/web/src/x/B.test.tsx", fixture, catalog)).toEqual([]);
    expect(testLiterals("apps/web/src/x/C.test.tsx", `screen.getByRole("button", { name: copy.lists.removeChip("Name") });`, catalog)).toEqual([]);
  });
  test("catalog text that breaks a style rule", () => {
    const source = `export const x = { a: "Don't do that.", b: "Saving...", c: \`We saved \${name}.\`, d: "Saved.", e: "Saved!" };`;
    expect(catalogStyle(`${catalogDir}x.ts`, source).map((hit) => hit.kind)).toEqual(["straight quote", "three dots", "banned word", "banned mark"]);
  });
});

describe("text lives in the catalog", () => {
  test("no user-facing text in source outside it", { timeout: 60_000 }, () => {
    const files = [...allFiles.filter((file) => !notSource.test(file) && !skipDir.test(file)), ...extraFiles];
    const hits = files
      .flatMap((file) => scan(file, read(file)))
      .filter((hit) => !isAllowed(hit));
    judge("hardCoded", "Text outside the catalog", hits);
  });

  test("no test types out catalog text", { timeout: 60_000 }, () => {
    const catalog = fixedCopy();
    const hits = allFiles.filter((file) => /\.test\.tsx?$/.test(file) && !skipDir.test(file)).flatMap((file) => testLiterals(file, read(file), catalog))
      .filter((hit) => !isAllowed(hit));
    judge("testLiterals", "Tests that type out catalog text (use the key)", hits);
  });

  test("the catalog keeps the mechanical style rules", () => {
    const files = allFiles.filter((file) => file.startsWith(catalogDir) && !notSource.test(file));
    judge("catalogStyle", "Catalog text that breaks a style rule", files.flatMap((file) => catalogStyle(file, read(file))));
  });

  test("the page title and the installed app's name are the catalog's app name", () => {
    const appName = (copy.app as { appName?: unknown }).appName;
    const title = /<title>([^<]*)<\/title>/.exec(read("apps/web/index.html"))?.[1];
    const manifest = manifestNames(read("apps/web/vite.config.ts"));
    if (typeof appName !== "string") {
      console.log("No copy.app.appName yet: the page title and manifest name are not checked.");
      expect(strict.hardCoded).not.toBe(true);
      return;
    }
    expect({ title, ...manifest }).toEqual({ title: appName, name: appName, short_name: appName });
  });
});

// The manifest's `name` and `short_name` in the Vite config, read from a literal, a constant or a catalog key.
function manifestNames(source: string): Record<string, unknown> {
  const ast = parseFile("vite.config.ts", source);
  const constants = new Map<string, Node>();
  let manifest: Node | undefined;
  walkAll(ast, (node) => {
    if (node.type === "VariableDeclarator" && sub(node, "id")?.type === "Identifier" && sub(node, "init")) constants.set(String(sub(node, "id")?.name), sub(node, "init") as Node);
    if (node.type === "ObjectProperty" && sub(node, "key")?.name === "manifest") manifest = sub(node, "value");
    return true;
  });
  const resolve = (node: Node | undefined): unknown => {
    if (node?.type === "StringLiteral") return node.value;
    if (node?.type === "Identifier") return resolve(constants.get(String(node.name)));
    const path = node ? source.slice(node.start ?? 0, node.end ?? 0).split(".") : [];
    if (path[0] !== "copy") return undefined;
    return path.slice(1).reduce<unknown>((at, key) => (typeof at === "object" && at !== null ? (at as Record<string, unknown>)[key] : undefined), copy);
  };
  const names: Record<string, unknown> = {};
  for (const property of (manifest?.properties as Node[] | undefined) ?? []) {
    const key = String(sub(property, "key")?.name);
    if (key === "name" || key === "short_name") names[key] = resolve(sub(property, "value"));
  }
  return names;
}
