import type { ApiErrorCode } from "@/types/meeting";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class ApiError<T = unknown> extends Error {
  readonly status: number;
  readonly data: T;
  /** Machine-readable code from the API's `{detail: {code, message}}` errors. */
  readonly code: ApiErrorCode | null;

  constructor(message: string, status: number, data: T, code: ApiErrorCode | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.data = data;
    this.code = code;
  }
}

/**
 * Calls the API from the browser.
 *
 * Relative backend paths (e.g. "meetings") go through the `/api/backend/*`
 * proxy, which attaches the HTTP-only session cookie on the server.
 * Paths starting with `/api/` stay on the Next.js origin.
 */
export async function apiRequest<TResponse = unknown>(
  endpoint: string,
  body: unknown = undefined,
  method: HttpMethod = "GET",
): Promise<TResponse> {
  const headers = new Headers({ Accept: "application/json" });
  let requestBody: BodyInit | undefined;
  if (method !== "GET" && body !== undefined && body !== null) {
    headers.set("Content-Type", "application/json");
    requestBody = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(resolveEndpoint(endpoint), {
      method,
      headers,
      body: requestBody,
      credentials: "include",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (reason) {
    if (reason instanceof DOMException && reason.name === "TimeoutError") {
      throw new ApiError("The request timed out. Please try again.", 408, null);
    }
    throw new ApiError("Can't reach the server. Check your connection.", 0, null);
  }

  if (response.status === 204) return undefined as TResponse;

  const payload = await parsePayload(response);
  if (!response.ok) {
    const { message, code } = extractError(payload, response.status);
    throw new ApiError(message, response.status, payload, code);
  }
  return payload as TResponse;
}

function resolveEndpoint(endpoint: string): string {
  if (/^https?:\/\//.test(endpoint) || endpoint.startsWith("/api/")) return endpoint;
  return `/api/backend/${endpoint.replace(/^\/+/, "")}`;
}

async function parsePayload(response: Response): Promise<unknown> {
  const type = response.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    try {
      return await response.json();
    } catch {
      return null;
    }
  }
  const text = await response.text();
  return text || null;
}

function extractError(
  payload: unknown,
  status: number,
): { message: string; code: ApiErrorCode | null } {
  const fallback =
    status === 429
      ? "Too many requests. Please wait a moment."
      : status >= 500
        ? "Something went wrong on our side. Please try again."
        : "Request failed.";
  if (!payload || typeof payload !== "object") return { message: fallback, code: null };

  const p = payload as Record<string, unknown>;
  const detail = p.detail ?? p.message;
  if (typeof detail === "string") return { message: detail, code: null };
  if (Array.isArray(detail)) {
    // FastAPI validation errors
    const first = detail[0] as { msg?: string; loc?: unknown[] } | undefined;
    const field = first?.loc?.[first.loc.length - 1];
    const msg = first?.msg?.replace(/^Value error, /, "") ?? fallback;
    return { message: field && typeof field === "string" ? `${field}: ${msg}` : msg, code: null };
  }
  if (detail && typeof detail === "object") {
    const d = detail as { message?: string; code?: ApiErrorCode };
    return { message: d.message ?? fallback, code: d.code ?? null };
  }
  return { message: fallback, code: null };
}

export function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return "Something went wrong.";
}
