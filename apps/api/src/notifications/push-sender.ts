import { isIP } from "node:net";
import { copy, isRecord, type PushMessage } from "@nextrole/shared";
import * as webPush from "web-push";
import { Refusal } from "../errors.js";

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

export type PushSendResult = { ok: true } | { ok: false; gone: boolean; error: unknown };

export interface PushSender {
  generateKeys: () => VapidKeys;
  send: (target: PushTarget, message: PushMessage, vapid: VapidKeys) => Promise<PushSendResult>;
}

const maxEndpointLength = 2048;
const p256dhByteLength = 65;
const authByteLength = 16;
const base64UrlPattern = /^[A-Za-z0-9_-]+$/;
const goneStatusCodes = new Set([404, 410]);
const defaultSubject = "mailto:notifications@nextrole.local";

function isPrivateHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (lower === "localhost" || lower.endsWith(".localhost") || lower.endsWith(".local")) return true;
  return isIP(lower.replace(/^\[|\]$/g, "")) !== 0;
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
        });
        return { ok: true };
      } catch (error) {
        const statusCode = error instanceof webPush.WebPushError ? error.statusCode : undefined;
        return { ok: false, gone: statusCode !== undefined && goneStatusCodes.has(statusCode), error };
      }
    },
  };
}
