/**
 * LiveKit participant identities are "<account or guest id>.<random>" (see the API's
 * make_participant_identity), so every browser tab is a distinct participant while
 * the person behind it can still be recognised.
 */
export function identityIdOf(participantIdentity: string): string {
  const dot = participantIdentity.lastIndexOf(".");
  return dot === -1 ? participantIdentity : participantIdentity.slice(0, dot);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Stable hue per person so avatars are easy to tell apart. */
export function avatarHue(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) | 0;
  return Math.abs(hash) % 360;
}
