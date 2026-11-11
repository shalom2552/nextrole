export class ApiError extends Error {}

interface ApiRequest {
  method?: "GET" | "POST" | "PUT" | "PATCH";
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
    throw new ApiError(payload?.message ?? `Request failed (${response.status}).`);
  }
  return payload as T;
}
