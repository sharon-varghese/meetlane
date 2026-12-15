import { forwardedHeaders, getApiBaseUrl } from "@/lib/auth/server";
import { getSessionToken } from "@/lib/auth/session";

type RouteContext = {
  params: Promise<{ path: string[] }>;
};

const BODY_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
const FORWARDED_RESPONSE_HEADERS = ["content-type", "cache-control", "x-request-id"] as const;

/** Forwards browser calls to the API, attaching the HTTP-only session cookie server-side. */
async function proxyRequest(request: Request, context: RouteContext) {
  const apiBaseUrl = getApiBaseUrl();
  if (!apiBaseUrl) {
    return Response.json({ detail: "API_BASE_URL is not configured." }, { status: 503 });
  }

  const { path } = await context.params;
  if (!path.length || path.some((segment) => segment === "." || segment === "..")) {
    return Response.json({ detail: "Invalid API endpoint." }, { status: 400 });
  }

  const requestUrl = new URL(request.url);
  const upstreamUrl = new URL(path.map((s) => encodeURIComponent(s)).join("/"), apiBaseUrl);
  upstreamUrl.search = requestUrl.search;

  const headers = forwardedHeaders(request);
  headers.set("Accept", request.headers.get("accept") ?? "application/json");
  const contentType = request.headers.get("content-type");
  if (contentType) headers.set("Content-Type", contentType);
  const accessToken = getSessionToken(request);
  if (accessToken) headers.set("Cookie", `access_token=${accessToken}`);

  try {
    const upstream = await fetch(upstreamUrl, {
      method: request.method,
      headers,
      body: BODY_METHODS.has(request.method) ? await request.arrayBuffer() : undefined,
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    const responseHeaders = new Headers();
    for (const name of FORWARDED_RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(upstream.status === 204 ? null : upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error("API proxy request failed", upstreamUrl.pathname, error);
    return Response.json({ detail: "The API is currently unavailable." }, { status: 502 });
  }
}

export const GET = proxyRequest;
export const POST = proxyRequest;
export const PUT = proxyRequest;
export const PATCH = proxyRequest;
export const DELETE = proxyRequest;
