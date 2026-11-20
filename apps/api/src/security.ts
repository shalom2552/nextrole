import helmet from "@fastify/helmet";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

const readMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const ownSite = new Set(["same-origin", "none"]);

// A browser too old for fetch metadata still sends Origin on a cross-site write. The proxies in front of the api
// (Vite's, `tailscale serve`) keep the browser's Host, so the app's own calls name the same host in both.
function isOwnOrigin(origin: string, host: string | undefined): boolean {
  return URL.canParse(origin) && new URL(origin).host === host;
}

// Browsers say where a request comes from in Sec-Fetch-Site. Another site's page can send a write the browser does
// not preflight (a form post or a no-cors fetch, such as an undo), so writes are taken from this origin only. The web's
// calls are same-origin through its proxy; tools that send neither fetch metadata nor Origin (the seed, tests) pass.
async function refuseCrossSite(request: FastifyRequest, reply: FastifyReply) {
  if (readMethods.has(request.method)) return;
  const site = request.headers["sec-fetch-site"];
  const { origin } = request.headers;
  if (site === undefined ? origin === undefined || isOwnOrigin(origin, request.headers.host) : ownSite.has(String(site))) return;
  return reply.code(403).send({ message: "Changes can only be made from the app itself." });
}

// Standard response headers (nosniff, no framing, same-origin resources); bodies are JSON only, so a cross-site form
// cannot post text the routes would read. HSTS is left to whatever serves the page over HTTPS: sent from here, it
// would pin the app's host to HTTPS for a year through the proxy, whatever that server is set up to do. The same goes
// for upgrade-insecure-requests, which also breaks the page on plain http (the `browser` service's checks).
export function secure(app: FastifyInstance) {
  app.register(helmet, { hsts: false, contentSecurityPolicy: { directives: { upgradeInsecureRequests: null } } });
  app.removeContentTypeParser("text/plain");
  app.addHook("onRequest", refuseCrossSite);
}
