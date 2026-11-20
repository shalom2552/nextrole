import { promisify } from "node:util";
import { brotliCompress, constants, gzip } from "node:zlib";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

// Below this a compressed body saves less than the header it costs.
const minBytes = 1024;

// Fonts and raster images are compressed formats already: another pass costs time and saves nothing.
const compressedTypes = /^(font\/|image\/(?!svg))/;

const brotli = promisify(brotliCompress);
const gzipped = promisify(gzip);

const encoders = {
  br: (body: Buffer) => brotli(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 4, [constants.BROTLI_PARAM_SIZE_HINT]: body.length } }),
  gzip: (body: Buffer) => gzipped(body, { level: 6 }),
};
type Encoding = keyof typeof encoders;
const preferred: readonly Encoding[] = ["br", "gzip"];

function chosen(header: string | undefined): Encoding | undefined {
  const accepted = new Set<string>();
  for (const part of (header ?? "").toLowerCase().split(",")) {
    const [name, ...params] = part.split(";").map((piece) => piece.trim());
    const quality = params.find((param) => param.startsWith("q="));
    if (name && (quality === undefined || Number(quality.slice(2)) > 0)) accepted.add(name);
  }
  return preferred.find((encoding) => accepted.has(encoding));
}

// HEAD answers carry no body, so they are left alone. An encoder that fails sends the body plain: headers naming an
// encoding the body does not have would make the browser drop the answer.
async function compressBody(request: FastifyRequest, reply: FastifyReply, payload: unknown) {
  if (request.method === "HEAD" || (typeof payload !== "string" && !Buffer.isBuffer(payload))) return payload;
  const body = typeof payload === "string" ? Buffer.from(payload) : payload;
  if (body.length < minBytes || reply.hasHeader("content-encoding") || compressedTypes.test(String(reply.getHeader("content-type") ?? ""))) return payload;
  const vary = reply.getHeader("vary");
  reply.header("vary", vary ? `${vary}, Accept-Encoding` : "Accept-Encoding");
  const encoding = chosen(request.headers["accept-encoding"]);
  if (!encoding) return payload;
  let encoded: Buffer;
  try {
    encoded = await encoders[encoding](body);
  } catch (error) {
    request.log.error({ err: error }, `${encoding} encoding failed; sent the answer plain`);
    return payload;
  }
  reply.header("content-encoding", encoding);
  reply.removeHeader("content-length");
  return encoded;
}

// Lists run to megabytes of JSON, which a phone on a slow connection pays for in seconds.
export function compress(app: FastifyInstance) {
  app.addHook("onSend", compressBody);
}
