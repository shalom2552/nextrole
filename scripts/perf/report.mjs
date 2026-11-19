// Markdown tables from measure outputs: api S and L side by side, screens, flows, bundle.
// Run: scripts/perf/perf.sh report <files...> (api, web and bundle JSON, in any order)
import { readFileSync } from "node:fs";

const inputs = process.argv.slice(2).map((file) => ({ file, ...JSON.parse(readFileSync(file, "utf8")) }));
const kib = (n) => (n === null || n === undefined ? "-" : n < 1024 ? `${n} B` : n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MiB` : `${(n / 1024).toFixed(1)} KiB`);
const val = (n) => (n === null || n === undefined ? "-" : String(n));
const lines = [];

const apis = inputs.filter((i) => i.measure === "api");
if (apis.length) {
  const sizes = apis.map((a) => a.size);
  lines.push(`## Api (${apis.map((a) => `${a.size.toUpperCase()}: load ${a.load}`).join("; ")})`, "");
  lines.push(`| Route | Case | ${sizes.map((s) => `${s.toUpperCase()} ms | ${s.toUpperCase()} bytes | ${s.toUpperCase()} sql`).join(" | ")} |`);
  lines.push(`|---|---|${sizes.map(() => "---:|---:|---:").join("|")}|`);
  const key = (r) => `${r.route}\u0000${r.case.replace(/\d+ (applications|contacts)/, "N $1")}`;
  const order = [...new Set(apis.flatMap((a) => a.results.map(key)))];
  for (const k of order) {
    const [route, label] = k.split("\u0000");
    const cells = apis.map((a) => {
      const r = a.results.find((x) => key(x) === k);
      return r ? `${r.ms} | ${kib(r.bytes)} | ${r.statements}` : "- | - | -";
    });
    lines.push(`| \`${route}\` | ${label} | ${cells.join(" | ")} |`);
  }
  lines.push("");
}

for (const web of inputs.filter((i) => i.measure === "web")) {
  lines.push(`## Screens, ${web.size.toUpperCase()}, ${web.build} build, ${web.profile} (load ${web.loadAtStart} to ${web.loadAtEnd ?? "?"})`, "");
  lines.push("| Screen | cold ms | cold req | cold bytes | warm ms | warm req | warm bytes | warm long tasks ms | api reads | DOM nodes |");
  lines.push("|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|");
  for (const s of web.screens) {
    const c = s.cold ?? {};
    lines.push(`| ${s.screen} | ${val(c.readyMs)} | ${val(c.overWire)} | ${kib(c.bytes)} | ${val(s.warm.readyMs)} | ${val(s.warm.overWire)} | ${kib(s.warm.bytes)} | ${val(s.warm.longTaskMs)} | ${val(s.warm.apiOnce?.length)} | ${val(s.warm.domNodes)} |`);
  }
  lines.push("");
  if (web.flows.length) {
    lines.push(`## Flows, ${web.size.toUpperCase()}, ${web.build} build, ${web.profile}`, "");
    lines.push("| Flow | ms (median) | first run | min-max | settled ms | INP ms | api calls |");
    lines.push("|---|---:|---:|---:|---:|---:|---:|");
    for (const f of web.flows) lines.push(`| ${f.flow} | ${val(f.ms)} | ${val(f.first)} | ${val(f.min)}-${val(f.max)} | ${val(f.settledMs)} | ${val(f.inpMs)} | ${val(f.apiCalls)} |`);
    lines.push("");
  }
  if (web.errors.length) lines.push("Errors:", ...web.errors.map((e) => `- ${e}`), "");
}

for (const bundle of inputs.filter((i) => i.initial)) {
  lines.push("## Bundle (production build)", "");
  lines.push(`Loaded up front: ${bundle.initial.files.length} files, ${kib(bundle.initial.raw)} raw, ${kib(bundle.initial.gzip)} gzip. Service worker precache: ${bundle.precache.count} entries, ${kib(bundle.precache.raw)}.`, "");
  lines.push("| File | raw | gzip |", "|---|---:|---:|");
  for (const f of bundle.files.filter((f) => f.raw > 2048)) lines.push(`| ${f.file} | ${kib(f.raw)} | ${kib(f.gzip)} |`);
  if (bundle.mainChunkByPackage) {
    lines.push("", `Main chunk by package (minified bytes, from its source map):`, "", "| Package | bytes |", "|---|---:|");
    for (const p of bundle.mainChunkByPackage.byPackage.slice(0, 15)) lines.push(`| ${p.package} | ${kib(p.bytes)} |`);
  }
  lines.push("");
}
console.log(lines.join("\n"));
