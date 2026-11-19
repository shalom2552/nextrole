import { copy } from "@nextrole/shared";
import { afterEach, expect, test, vi } from "vitest";
import { ApiError, apiRequest, errorMessage, failureMessage, isTransient } from "./client";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function failure(answer: () => Promise<Response>): Promise<ApiError> {
  vi.stubGlobal("fetch", vi.fn(answer));
  const thrown = await apiRequest("/api/anything").catch((error: unknown) => error);
  expect(thrown).toBeInstanceOf(ApiError);
  return thrown as ApiError;
}

test("a request that never reaches the server says so in plain words, not the browser's", async () => {
  const error = await failure(() => Promise.reject(new TypeError("Failed to fetch")));

  expect(error.status).toBe(0);
  expect(error.message).not.toContain("fetch");
  expect(error.message).toBe(copy.common.unreachableError);
  expect(isTransient(error)).toBe(true);
});

test("offline, the failure says the device is offline", async () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const error = await failure(() => Promise.reject(new TypeError("Failed to fetch")));

  expect(error.status).toBe(0);
  expect(error.message).toBe(copy.common.offlineError);
});

test("a failed action with no answer gives the short reason, so the toast keeps to two lines", () => {
  const failed = copy.optionLists.sheet.deleteError;
  expect(failureMessage(new ApiError(copy.common.offlineError, 0), failed)).toBe(`${failed} ${copy.common.offlineReason}`);
  expect(failureMessage(new ApiError(copy.common.unreachableError, 0), failed)).toBe(`${failed} ${copy.common.checkConnection}`);
});

test("a request with no answer in time is given up and says so", async () => {
  const error = await failure(() => Promise.reject(new DOMException("signal timed out", "TimeoutError")));

  expect(error.status).toBe(0);
  expect(error.message).toBe(copy.common.timedOutError);
});

test("every request carries a timeout", async () => {
  const fetch = vi.fn(async (_path: string, _init: RequestInit) => Response.json([]));
  vi.stubGlobal("fetch", fetch);

  await apiRequest("/api/anything");

  expect(fetch.mock.calls[0]?.[1].signal).toBeInstanceOf(AbortSignal);
});

test("a gateway error page with no api body reads as the server not answering", async () => {
  const error = await failure(async () => new Response("<html>Bad Gateway</html>", { status: 502 }));

  expect(error.status).toBe(502);
  expect(error.message).toBe(copy.common.serverDownError);
  expect(isTransient(error)).toBe(true);
});

test("an error with no message never shows its status code", async () => {
  const error = await failure(async () => new Response(null, { status: 500 }));

  expect(error.message).toBe(copy.common.unexpectedError);
  expect(isTransient(error)).toBe(false);
});

test("the api's own message and field errors come through", async () => {
  const error = await failure(async () => Response.json({ message: "Email is not valid.", errors: { email: "Email is not valid." } }, { status: 400 }));

  expect(error.status).toBe(400);
  expect(error.message).toBe("Email is not valid.");
  expect(error.errors).toEqual({ email: "Email is not valid." });
  expect(isTransient(error)).toBe(false);
});

test("the api's busy answer is worth trying again", async () => {
  const error = await failure(async () => Response.json({ message: copy.server.busyError }, { status: 503 }));

  expect(error.message).toBe(copy.server.busyError);
  expect(isTransient(error)).toBe(true);
});

test("errorMessage shows only the api's words; any other error gets the fallback", () => {
  expect(errorMessage(new ApiError("Name is taken.", 409), copy.common.saveError)).toBe("Name is taken.");
  expect(errorMessage(new TypeError("Cannot read properties of undefined"), copy.common.saveError)).toBe(copy.common.saveError);
  expect(errorMessage("nope", copy.common.saveError)).toBe(copy.common.saveError);
});

test("a write outlives the page that sent it, as long as its body fits the browser's keepalive budget", async () => {
  const sent: RequestInit[] = [];
  const answers: ((response: Response) => void)[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((_path: string, init: RequestInit) => {
      sent.push(init);
      return new Promise<Response>((resolve) => answers.push(resolve));
    }),
  );
  const big = { notes: "x".repeat(40 * 1024) };

  const read = apiRequest("/api/settings");
  const first = apiRequest("/api/entities/organizations/1", { method: "PATCH", body: big });
  const second = apiRequest("/api/entities/organizations/2", { method: "PATCH", body: big });
  const huge = apiRequest("/api/entities/organizations/3", { method: "PATCH", body: { notes: "x".repeat(70 * 1024) } });
  for (const answer of answers) answer(Response.json({}));
  await Promise.all([read, first, second, huge]);

  expect(sent.map((init) => init.keepalive)).toEqual([false, true, false, false]);

  const after = apiRequest("/api/entities/organizations/1", { method: "PATCH", body: big });
  answers.at(-1)?.(Response.json({}));
  await after;
  expect(sent.at(-1)?.keepalive).toBe(true);
});

test("a keepalive body counts against the budget until its answer has been read", async () => {
  const sent: RequestInit[] = [];
  let finish = () => {};
  let reading = () => {};
  const read = new Promise<void>((resolve) => {
    reading = resolve;
  });
  const slowBody = new ReadableStream<Uint8Array>({
    start(controller) {
      finish = () => {
        controller.enqueue(new TextEncoder().encode("{}"));
        controller.close();
      };
    },
    pull() {
      reading();
    },
  }, { highWaterMark: 0 });
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_path: string, init: RequestInit) => {
      sent.push(init);
      return sent.length === 1 ? new Response(slowBody, { headers: { "content-type": "application/json" } }) : Response.json({});
    }),
  );
  const big = { notes: "x".repeat(40 * 1024) };

  const first = apiRequest("/api/entities/organizations/1", { method: "PATCH", body: big });
  // Its answer's headers are in; its body is still coming.
  await read;
  await apiRequest("/api/entities/organizations/2", { method: "PATCH", body: big });
  finish();
  await first;
  await apiRequest("/api/entities/organizations/3", { method: "PATCH", body: big });

  expect(sent.map((init) => init.keepalive)).toEqual([true, false, true]);
});

test("a server answer that time will not fix is not tried again", () => {
  expect(isTransient(new ApiError("HTTP version not supported.", 505))).toBe(false);
  expect(isTransient(new ApiError("Insufficient storage.", 507))).toBe(false);
});
