export interface MediaPrefs {
  audio: boolean;
  video: boolean;
  audioDeviceId?: string;
  videoDeviceId?: string;
}

const KEY = "zc.media";
const NAME_KEY = "zc.guestName";

export function loadMediaPrefs(): MediaPrefs {
  if (typeof window === "undefined") return { audio: true, video: true };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { audio: true, video: true, ...JSON.parse(raw) };
  } catch {
    // ignore corrupt storage
  }
  return { audio: true, video: true };
}

export function saveMediaPrefs(prefs: MediaPrefs): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    // storage may be unavailable (private mode)
  }
}

export function loadGuestName(): string {
  if (typeof window === "undefined") return "";
  return localStorage.getItem(NAME_KEY) ?? "";
}

export function saveGuestName(name: string): void {
  try {
    localStorage.setItem(NAME_KEY, name);
  } catch {
    // ignore
  }
}
