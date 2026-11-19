// Sizes of a production build: every file raw and gzip, what index.html loads up front, and what the service worker
// precaches. Run by perf.sh bundle after `vite build --outDir <dist>`.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { gzipSync } from "node:zlib";

const [dist, out, mapDir] = process.argv.slice(2);
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else {
      const body = readFileSync(path);
      files.push({ file: relative(dist, path), raw: body.length, gzip: gzipSync(body).length });
    }
  }
};
walk(dist);
files.sort((a, b) => b.raw - a.raw);

const html = readFileSync(join(dist, "index.html"), "utf8");
const upFront = [...html.matchAll(/(?:src|href)="\/([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const sum = (list, key) => list.reduce((total, f) => total + f[key], 0);
const byFile = new Map(files.map((f) => [f.file, f]));
const initial = upFront.map((file) => byFile.get(file)).filter(Boolean);

const sw = readFileSync(join(dist, "sw.js"), "utf8");
const precached = [...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1].replace(/^\//, ""));
const precache = precached.map((file) => byFile.get(file) ?? { file, raw: 0, gzip: 0 });

// Which packages the largest chunk's bytes come from, read from its source map (a second build made with --sourcemap
// into <dist>-map): each generated segment is counted against the source it maps to, up to the next segment.
function breakdown(mapDir) {
  let map;
  let name;
  try {
    // Its own build: the source map comment changes the chunk's hash, so it is found by size.
    name = `assets/${readdirSync(join(mapDir, "assets")).filter((f) => f.endsWith(".js")).sort((a, b) => statSync(join(mapDir, "assets", b)).size - statSync(join(mapDir, "assets", a)).size)[0]}`;
    map = JSON.parse(readFileSync(join(mapDir, `${name}.map`), "utf8"));
  } catch {
    return null;
  }
  const code = readFileSync(join(mapDir, name), "utf8").split("\n");
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const decode = (segment) => {
    const values = [];
    let value = 0;
    let shift = 0;
    for (const c of segment) {
      const digit = chars.indexOf(c);
      value += (digit & 31) << shift;
      if (digit & 32) shift += 5;
      else {
        values.push(value & 1 ? -(value >>> 1) : value >>> 1);
        value = 0;
        shift = 0;
      }
    }
    return values;
  };
  const owner = (source) => {
    const match = source.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/);
    return match ? match[1] : source.includes("packages/shared") ? "@nextrole/shared" : "app src";
  };
  const totals = new Map();
  let source = 0;
  map.mappings.split(";").forEach((line, row) => {
    const segments = line.split(",").filter(Boolean).map(decode);
    let column = 0;
    const starts = [];
    for (const segment of segments) {
      column += segment[0];
      if (segment.length > 1) source += segment[1];
      starts.push([column, segment.length > 1 ? source : -1]);
    }
    starts.forEach(([start, src], i) => {
      if (src < 0) return;
      const end = i + 1 < starts.length ? starts[i + 1][0] : (code[row]?.length ?? start);
      const key = owner(map.sources[src] ?? "");
      totals.set(key, (totals.get(key) ?? 0) + (end - start));
    });
  });
  return { chunk: name, byPackage: [...totals].sort((a, b) => b[1] - a[1]).map(([pkg, bytes]) => ({ package: pkg, bytes })) };
}

const kb = (n) => `${(n / 1024).toFixed(1)} KiB`;
const result = {
  measuredAt: new Date().toISOString(),
  load: readFileSync("/proc/loadavg", "utf8").trim(),
  initial: { files: initial, raw: sum(initial, "raw"), gzip: sum(initial, "gzip") },
  js: { count: files.filter((f) => f.file.endsWith(".js")).length, raw: sum(files.filter((f) => f.file.endsWith(".js")), "raw"), gzip: sum(files.filter((f) => f.file.endsWith(".js")), "gzip") },
  precache: { count: precache.length, raw: sum(precache, "raw"), gzip: sum(precache, "gzip"), files: precached },
  files,
  mainChunkByPackage: mapDir ? breakdown(mapDir) : null,
};
writeFileSync(out, JSON.stringify(result, null, 2));

console.log(`initial load (index.html refs): ${initial.length} files, ${kb(result.initial.raw)} raw, ${kb(result.initial.gzip)} gzip`);
console.log(`all js: ${result.js.count} files, ${kb(result.js.raw)} raw, ${kb(result.js.gzip)} gzip`);
console.log(`service worker precache: ${precache.length} entries, ${kb(result.precache.raw)} raw`);
if (result.mainChunkByPackage) {
  console.log(`\n${result.mainChunkByPackage.chunk} by package (minified bytes, from its source map):`);
  for (const { package: pkg, bytes } of result.mainChunkByPackage.byPackage.slice(0, 20)) console.log(`  ${pkg.padEnd(40)} ${kb(bytes).padStart(11)}`);
}
console.log("\nfile                                          raw        gzip");
for (const f of files.filter((f) => f.raw > 2048)) console.log(`${f.file.padEnd(44)} ${kb(f.raw).padStart(11)} ${kb(f.gzip).padStart(11)}`);
