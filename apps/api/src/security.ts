import helmet from "@fastify/helmet";
import { copy } from "@nextrole/shared";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const ownSite = new Set(["same-origin", "none"]);

function isOwnOrigin(origin: string, host: string | undefined): boolean {
  return URL.canParse(origin) && new URL(origin).host === host;
}

async function refuseCrossSite(request: FastifyRequest, reply: FastifyReply) {
  if (readMethods.has(request.method)) return;
  const site = request.headers["sec-fetch-site"];
  const { origin } = request.headers;
  if (site === undefined ? origin === undefined || isOwnOrigin(origin, request.headers.host) : ownSite.has(String(site))) return;
  return reply.code(403).send({ message: copy.server.crossSiteError });
}

export function secure(app: FastifyInstance) {
  app.register(helmet, { hsts: false, contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } });
  app.removeContentTypeParser("text/plain");
  app.addHook("onRequest", refuseCrossSite);
}
