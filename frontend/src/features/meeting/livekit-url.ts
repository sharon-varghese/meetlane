const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/**
 * The LiveKit signal URL to connect to.
 *
 * In development the API hands out `ws://localhost:7880`, which only works on
 * the machine running LiveKit. When the page itself is opened from another
 * device (a phone on the LAN via `make lan`, which proxies `/rtc` to LiveKit),
 * use the page's own origin instead. Production URLs are returned unchanged.
 */
export function resolveLiveKitUrl(serverUrl: string): string {
  if (typeof window === "undefined") return serverUrl;
  let host: string;
  try {
    host = new URL(serverUrl).hostname;
  } catch {
    return serverUrl;
  }
  const page = window.location;
  if (!LOOPBACK_HOSTS.has(host) || LOOPBACK_HOSTS.has(page.hostname)) return serverUrl;
  return `${page.protocol === "https:" ? "wss" : "ws"}://${page.host}`;
}
