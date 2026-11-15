import helmet from "@fastify/helmet";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const sameSite = new Set(["same-origin", "none"]);

// Browsers say where a request comes from in Sec-Fetch-Site. Another site's page can send a write the browser does
// not preflight (a form post or a no-cors fetch, such as an undo), so writes are taken from this origin only. The web's
// calls are same-origin through its proxy; tools that send no fetch metadata (the seed, tests) pass.
async function refuseCrossSite(request: FastifyRequest, reply: FastifyReply) {
  if (readMethods.has(request.method)) return;
  const site = request.headers["sec-fetch-site"];
  if (site === undefined || sameSite.has(String(site))) return;
  return reply.code(403).send({ message: "Changes can only be made from the app itself." });
}

// Standard response headers (nosniff, no framing, same-origin resources); bodies are JSON only, so a cross-site form
// cannot post text the routes would read.
export function secure(app: FastifyInstance) {
  app.register(helmet);
  app.removeContentTypeParser("text/plain");
  app.addHook("onRequest", refuseCrossSite);
}
