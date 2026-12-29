import { Agent } from "node:https";
import { copy, isRecord, type PushMessage } from "@nextrole/shared";
import * as webPush from "web-push";
import { Refusal } from "../errors.js";
import { isPrivateHost, publicLookup } from "../network.js";

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
  subject: string;
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export type PushSendResult = { ok: true } | { ok: false; gone: boolean; retryAfterMs?: number; error: unknown };

export interface PushSender {
  generateKeys: () => VapidKeys;
  send: (target: PushTarget, message: PushMessage, vapid: VapidKeys) => Promise<PushSendResult>;
}

const maxEndpointLength = 2048;
const p256dhByteLength = 65;
const authByteLength = 16;
const base64UrlPattern = /^[A-Za-z0-9_-]+$/;
const goneStatusCodes = new Set([404, 410]);
const sendTimeoutMs = 10_000;
const defaultSubject = "mailto:notifications@nextrole.local";

function retryAfterOf(value: string | string[] | undefined): number | undefined {
  if (typeof value !== "string") return undefined;
  const ms = /^\d+$/.test(value) ? Number(value) * 1_000 : Date.parse(value) - Date.now();
  return ms > 0 ? ms : undefined;
}

export function parsePushEndpoint(value: unknown): string {
  if (typeof value !== "string") throw new Refusal(400, copy.server.push.endpointError);
  if (value.length > maxEndpointLength) throw new Refusal(400, copy.server.push.endpointTooLongError);
  if (!URL.canParse(value)) throw new Refusal(400, copy.server.push.endpointError);
  const url = new URL(value);
  if (url.protocol !== "https:" || !url.hostname || isPrivateHost(url.hostname)) throw new Refusal(400, copy.server.push.endpointError);
  return value;
}

function isBase64UrlLength(value: unknown, bytes: number): value is string {
  if (typeof value !== "string" || !base64UrlPattern.test(value)) return false;
  return Buffer.from(value, "base64url").byteLength === bytes;
}

export function parsePushKeys(value: unknown): { p256dh: string; auth: string } {
  if (!isRecord(value)) throw new Refusal(400, copy.server.push.keysError);
  if (!isBase64UrlLength(value.p256dh, p256dhByteLength)) throw new Refusal(400, copy.server.push.p256dhError);
  if (!isBase64UrlLength(value.auth, authByteLength)) throw new Refusal(400, copy.server.push.authError);
  return { p256dh: value.p256dh, auth: value.auth };
}

export function createWebPushSender(subject = process.env.VAPID_SUBJECT || defaultSubject): PushSender {
  const agent = new Agent({ lookup: publicLookup() });
  return {
    generateKeys() {
      const keys = webPush.generateVAPIDKeys();
      return { publicKey: keys.publicKey, privateKey: keys.privateKey, subject };
    },
    async send(target, message, vapid) {
      try {
        await webPush.sendNotification({ endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } }, JSON.stringify(message), {
          vapidDetails: { subject: vapid.subject, publicKey: vapid.publicKey, privateKey: vapid.privateKey },
          TTL: 86_400,
          timeout: sendTimeoutMs,
          agent,
        });
        return { ok: true };
      } catch (error) {
        if (!(error instanceof webPush.WebPushError)) return { ok: false, gone: false, error };
        return { ok: false, gone: goneStatusCodes.has(error.statusCode), retryAfterMs: retryAfterOf(error.headers["retry-after"]), error };
      }
    },
  };
}
