/**
 * Turns what people paste ("abc-defg-hij", "abcdefghij", a full invite link)
 * into a meeting code, or null if it doesn't look like one.
 */
export function parseMeetingCode(input: string): string | null {
  let value = input.trim();
  if (!value) return null;
  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean);
    value = parts[parts.length - 1] ?? "";
  } catch {
    // not a URL
  }
  const letters = value.toLowerCase().replace(/[^a-z]/g, "");
  if (letters.length !== 10) return null;
  return `${letters.slice(0, 3)}-${letters.slice(3, 7)}-${letters.slice(7)}`;
}

export function inviteLink(code: string, passcode?: string | null): string {
  const base = typeof window === "undefined" ? "" : window.location.origin;
  const url = `${base}/m/${code}`;
  return passcode ? `${url}?pwd=${encodeURIComponent(passcode)}` : url;
}
