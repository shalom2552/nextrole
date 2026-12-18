import { copy, type FieldErrors, timeZoneHeader } from "@nextrole/shared";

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
  timeout?: boolean;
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

async function answered(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch (cause) {
    throw noAnswer(0, cause);
  }
  if (response.ok) return response;
  const answer = apiMessage(await response.json().catch(() => null));
  throw answer ? new ApiError(answer.message, response.status, answer.errors) : noAnswer(response.status);
}

export async function apiRequest<T>(path: string, { method = "GET", body, timeout = true }: ApiRequest = {}): Promise<T> {
  const file = body instanceof Blob ? body : undefined;
  const json = body === undefined || file ? undefined : JSON.stringify(body);
  const size = file?.size ?? (json === undefined ? 0 : new Blob([json]).size);
  const keepalive = method !== "GET" && keepaliveInFlight + size <= keepaliveBudget;
  if (keepalive) keepaliveInFlight += size;
  try {
    const response = await answered(path, {
      method,
      headers: body === undefined ? undefined : { "content-type": "application/json", [timeZoneHeader]: browserTimeZone() },
      body: file ?? json,
      keepalive,
      signal: timeout ? AbortSignal.timeout(requestTimeoutMs) : undefined,
    });
    return (await response.json().catch(() => null)) as T;
  } finally {
    if (keepalive) keepaliveInFlight -= size;
  }
}

export async function apiFile(path: string): Promise<{ file: Blob; name: string }> {
  const response = await answered(path, {});
  const name = /filename="([^"]+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "";
  try {
    return { file: await response.blob(), name };
  } catch (cause) {
    throw noAnswer(0, cause);
  }
}

export function isRefusal(error: unknown): error is ApiError {
  return error instanceof ApiError && error.status >= 400 && error.status < 500;
}

export function isTransient(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status === 429 || isGateway(error.status));
}

export function errorMessage(error: unknown, fallback: string = copy.common.saveError): string {
  return error instanceof ApiError ? error.message : fallback;
}

const shortReasons = new Map<string, string>([
  [copy.common.unreachableError, copy.common.shortReason.checkConnection],
  [copy.common.offlineError, copy.common.shortReason.offline],
  [copy.common.unexpectedError, copy.common.shortReason.wentWrong],
  [copy.common.timedOutError, copy.common.shortReason.tookTooLong],
  [copy.common.serverDownError, copy.common.shortReason.serverDown],
]);

const shortReason = (why: string) => shortReasons.get(why) ?? why;

export function errorReason(error: unknown): string | undefined {
  return error instanceof ApiError ? shortReason(error.message) : undefined;
}

export function failureMessage(error: unknown, failed: string): string {
  return failedBecause(failed, errorMessage(error, copy.common.tryAgain));
}

export function failedBecause(failed: string, why: string): string {
  return `${failed} ${shortReason(why)}`;
}

export const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
