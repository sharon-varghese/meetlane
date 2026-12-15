"use client";

import { useParticipants } from "@livekit/components-react";
import { Check, Copy, Lock, Users } from "lucide-react";
import { useEffect, useState } from "react";

import { useToast } from "@/components/ui/toaster";
import { apiRequest } from "@/services/api-service";
import type { Meeting, RoomMetadata } from "@/types/meeting";

import { inviteLink } from "../meeting-code";
import { useMeeting } from "../meeting-context";

function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function TopBar({ metadata }: { metadata: RoomMetadata }) {
  const { code, isHost, passcode } = useMeeting();
  const { toast } = useToast();
  const participants = useParticipants();
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const [joinedAt] = useState(() => Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const startedAt = metadata.started_at ? Date.parse(metadata.started_at) : joinedAt;

  async function copyInvite() {
    let pwd = passcode;
    if (isHost) {
      // The host's invite includes the current passcode so guests skip typing it.
      pwd = await apiRequest<Meeting>(`meetings/${code}/details`)
        .then((m) => m.passcode)
        .catch(() => passcode);
    }
    await navigator.clipboard.writeText(inviteLink(code, pwd));
    setCopied(true);
    toast("Invite link copied", "success");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-ink-800 px-3 sm:px-4">
      <div className="flex min-w-0 items-center gap-2">
        {metadata.locked && (
          <Lock size={14} className="shrink-0 text-warn-400" aria-label="Meeting locked" />
        )}
        <h1 className="truncate text-sm font-semibold text-white">{metadata.title}</h1>
        <span className="hidden font-mono text-xs text-ink-400 sm:inline">{code}</span>
      </div>
      <div className="flex shrink-0 items-center gap-3 text-xs text-ink-400">
        <span className="flex items-center gap-1">
          <Users size={14} /> {participants.length}
        </span>
        <span className="font-mono tabular-nums">{formatElapsed(now - startedAt)}</span>
        <button onClick={copyInvite} className="btn-ghost px-2 py-1 text-xs">
          {copied ? <Check size={14} /> : <Copy size={14} />}
          <span className="hidden sm:inline">Invite</span>
        </button>
      </div>
    </header>
  );
}
