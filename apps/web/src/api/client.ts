import { copy, type FieldErrors } from "@nextrole/shared";

// Status 0: the request got no answer from the api (offline, unreachable, timed out).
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

// The api cancels its own statements after 5 seconds, so a request still open long after that is lost on the way.
const requestTimeoutMs = 15_000;

// A write sent as the page goes away (Back, the app sent to the background) must outlive it, and only a keepalive
// request does. Browsers allow 64 KiB of keepalive bodies in flight per page and reject a request past that, so a
// bigger write goes as a plain request: it still saves whenever the page stays alive long enough.
const keepaliveBudget = 60 * 1024;
let keepaliveInFlight = 0;

// Bad gateway, unavailable (the api's busy answer too) and gateway timeout pass with time; 505 and up do not.
const isGateway = (status: number) => status >= 502 && status <= 504;

// A transport failure (fetch rejects) or a gateway answer with no api body (the proxy's 502 or 504 while the api restarts).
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
    // The browser counts a keepalive body until its fetch is done, which is once the answer has been read.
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

// A failure worth trying again by itself: no answer, a gateway error or the api saying it is busy. A refusal (4xx)
// gives the same answer every time, and a 500 is a bug.
export function isTransient(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status === 429 || isGateway(error.status));
}

// What to show for a failure: the api's own words, or `fallback` for anything else (a bug's message is never shown).
export function errorMessage(error: unknown, fallback: string = copy.common.saveError): string {
  return error instanceof ApiError ? error.message : fallback;
}

// A failed action: `failed` ("Couldn’t delete “Remote”."), then why: the api's words, the short form of the sentence
// for no answer (offline, unreachable), so a toast keeps to two lines, or Try again when nothing says.
const shortReasons = new Map<string, string>([
  [copy.common.unreachableError, copy.common.checkConnection],
  [copy.common.offlineError, copy.common.offlineReason],
]);

export function failureMessage(error: unknown, failed: string): string {
  const why = errorMessage(error, copy.common.tryAgain);
  return `${failed} ${shortReasons.get(why) ?? why}`;
}
