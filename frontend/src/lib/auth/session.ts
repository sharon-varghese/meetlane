export const SESSION_COOKIE = "access_token";

/** Reads the HTTP-only session cookie from an incoming request (route handlers / proxy). */
export function getSessionToken(request: Request): string | null {
  const header = request.headers.get("cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join("="));
  }
  return null;
}

export const SESSION_MAX_AGE = 60 * 60 * 12; // keep in step with the API's ACCESS_TOKEN_EXPIRE_MINUTES

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}
