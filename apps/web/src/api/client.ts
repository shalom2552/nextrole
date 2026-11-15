export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

interface ApiRequest {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
}

export async function apiRequest<T>(path: string, { method = "GET", body }: ApiRequest = {}): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    throw new ApiError(payload?.message ?? `Request failed (${response.status}).`, response.status);
  }
  return payload as T;
}

// What to show for a failed request: the api's own words, or `fallback` when the failure carries none.
export function errorMessage(error: unknown, fallback = "Couldn't save."): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
