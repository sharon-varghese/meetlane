import "server-only";

/** Base URL of the FastAPI service, only ever used on the server. */
export function getApiBaseUrl(): string | null {
  const value = process.env.API_BASE_URL?.trim();
  if (!value) return null;
  return value.endsWith("/") ? value : `${value}/`;
}

/** Headers that let the API see the real client (rate limiting, logs). */
export function forwardedHeaders(request: Request): Headers {
  const headers = new Headers();
  const forwardedFor =
    request.headers.get("x-forwarded-for") ?? request.headers.get("x-real-ip");
  if (forwardedFor) headers.set("X-Forwarded-For", forwardedFor);
  const requestId = request.headers.get("x-request-id");
  if (requestId) headers.set("X-Request-ID", requestId);
  return headers;
}
