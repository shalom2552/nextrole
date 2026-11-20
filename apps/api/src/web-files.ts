import { readFile, stat } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import type { FastifyInstance, FastifyReply } from "fastify";

const contentTypes: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
};

// Files under assets/ are named by content hash. The rest must be revalidated, or a new build never reaches an installed app.
const hashed = "public, max-age=31536000, immutable";
const fresh = "no-cache";

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function send(reply: FastifyReply, path: string, cacheControl: string) {
  const body = await readFile(path);
  return reply
    .header("content-type", contentTypes[extname(path)] ?? "application/octet-stream")
    .header("cache-control", cacheControl)
    .send(body);
}

// A missing file under assets/ is a 404, not the page, or an old page would load index.html as a script chunk.
// Files are read whole so the compression hook can take them.
export function serveWebFiles(app: FastifyInstance, dir: string) {
  const root = resolve(dir);
  const page = resolve(root, "index.html");
  app.get("/*", async (request, reply) => {
    const rest = (request.params as { "*": string })["*"];
    if (rest === "api" || rest.startsWith("api/")) return reply.callNotFound();
    const path = resolve(root, rest);
    if (rest.includes("\0") || (path !== root && !path.startsWith(root + sep))) return reply.callNotFound();
    if (path !== root && (await isFile(path))) return send(reply, path, rest.startsWith("assets/") ? hashed : fresh);
    if (rest.startsWith("assets/") || !(await isFile(page))) return reply.callNotFound();
    return send(reply, page, fresh);
  });
}
