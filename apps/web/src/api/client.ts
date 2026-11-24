import { copy, type FieldErrors } from "@nextrole/shared";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly errors?: FieldErrors,
  ) {
    super(message);
  }
}

interface ApiRequest {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
}

const requestTimeoutMs = 15_000;

const keepaliveBudget = 60 * 1024;
let keepaliveInFlight = 0;

const isGateway = (status: number) => status >= 502 && status <= 504;

function noAnswer(status: number, cause?: unknown): ApiError {
  if (cause instanceof DOMException && cause.name === "TimeoutError") return new ApiError(copy.common.timedOutError, 0);
  if (status === 0) return new ApiError(typeof navigator !== "undefined" && !navigator.onLine ? copy.common.offlineError : copy.common.unreachableError, 0);
  return new ApiError(isGateway(status) ? copy.common.serverDownError : copy.common.unexpectedError, status);
}

function apiMessage(payload: unknown): { message: string; errors?: FieldErrors } | null {
  if (typeof payload !== "object" || payload === null || !("message" in payload)) return null;
  const { message, errors } = payload as { message: unknown; errors?: unknown };
  if (typeof message !== "string" || message === "") return null;
  return typeof errors === "object" && errors !== null ? { message, errors: errors as FieldErrors } : { message };
}

export async function apiRequest<T>(path: string, { method = "GET", body }: ApiRequest = {}): Promise<T> {
  const json = body === undefined ? undefined : JSON.stringify(body);
  const size = json === undefined ? 0 : new Blob([json]).size;
  const keepalive = method !== "GET" && keepaliveInFlight + size <= keepaliveBudget;
  if (keepalive) keepaliveInFlight += size;
  let response: Response;
  let payload: unknown;
  try {
    try {
      response = await fetch(path, {
        method,
        headers: json === undefined ? undefined : { "content-type": "application/json" },
        body: json,
        keepalive,
        signal: AbortSignal.timeout(requestTimeoutMs),
      });
    } catch (cause) {
      throw noAnswer(0, cause);
    }
    payload = await response.json().catch(() => null);
  } finally {
    if (keepalive) keepaliveInFlight -= size;
  }
  if (!response.ok) {
    const answer = apiMessage(payload);
    if (!answer) throw noAnswer(response.status);
    throw new ApiError(answer.message, response.status, answer.errors);
  }
  return payload as T;
}

export function isTransient(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status === 429 || isGateway(error.status));
}

export function errorMessage(error: unknown, fallback: string = copy.common.saveError): string {
  return error instanceof ApiError ? error.message : fallback;
}

const shortReasons = new Map<string, string>([
  [copy.common.unreachableError, copy.common.checkConnection],
  [copy.common.offlineError, copy.common.offlineReason],
]);

export function failureMessage(error: unknown, failed: string): string {
  return failedBecause(failed, errorMessage(error, copy.common.tryAgain));
}

export function failedBecause(failed: string, why: string): string {
  return `${failed} ${shortReasons.get(why) ?? why}`;
}

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
