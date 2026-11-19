// Preloaded into the measured api only (node --import): counts every statement the pg driver sends, and answers the
// count on :3999 (GET / reads, GET /reset clears). Requests are measured one at a time, so the count between two
// reads is that request's.
import { createRequire } from "node:module";
import http from "node:http";

const pg = createRequire("/app/apps/api/package.json")("pg");
let statements = 0;
let texts = new Map();
const query = pg.Client.prototype.query;
pg.Client.prototype.query = function (config, ...rest) {
  statements++;
  const text = (typeof config === "string" ? config : config?.text ?? "").replace(/\s+/g, " ").slice(0, 160);
  texts.set(text, (texts.get(text) ?? 0) + 1);
  return query.call(this, config, ...rest);
};

http
  .createServer((request, response) => {
    if (request.url === "/reset") {
      statements = 0;
      texts = new Map();
    }
    response.setHeader("content-type", "application/json");
    response.end(JSON.stringify({ statements, top: [...texts].sort((a, b) => b[1] - a[1]).slice(0, 5) }));
  })
  .listen(3999, "0.0.0.0");
