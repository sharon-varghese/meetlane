import "server-only";

import { cookies } from "next/headers";

import { forwardedHeaders, getApiBaseUrl } from "./server";
import { SESSION_COOKIE, sessionCookieOptions } from "./session";

/**
 * Calls an API auth endpoint and, on success, stores the returned token as an
 * HTTP-only cookie on this origin. The token itself never reaches browser JS.
 */
export async function exchangeForSession(request: Request, apiPath: string): Promise<Response> {
  const apiBaseUrl = getApiBaseUrl();
  if (!apiBaseUrl) {
    return Response.json({ detail: "API_BASE_URL is not configured." }, { status: 503 });
  }

  const headers = forwardedHeaders(request);
  headers.set("Content-Type", "application/json");
  headers.set("Accept", "application/json");

  let upstream: Response;
  try {
    upstream = await fetch(new URL(apiPath, apiBaseUrl), {
      method: "POST",
      headers,
      body: await request.text(),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return Response.json({ detail: "The API is currently unavailable." }, { status: 502 });
  }

  const payload = await upstream.json().catch(() => null);
  if (!upstream.ok || !payload?.access_token) {
    return Response.json(payload ?? { detail: "Request failed." }, { status: upstream.status });
  }

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, payload.access_token, sessionCookieOptions());
  return Response.json({ identity: payload.identity }, { status: upstream.status });
}
