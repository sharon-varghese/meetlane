"use client";

import {
  useParticipantAttribute,
  useParticipantInfo,
  useParticipants,
  useTrackMutedIndicator,
} from "@livekit/components-react";
import { type Participant, Track } from "livekit-client";
import { Hand, Mic, MicOff, UserMinus, Video, VideoOff } from "lucide-react";
import { useMemo, useState } from "react";

import { useToast } from "@/components/ui/toaster";
import { apiRequest, errorMessage } from "@/services/api-service";
import type { RoomMetadata } from "@/types/meeting";

import type { useLobby } from "../hooks/use-lobby";
import { avatarHue, identityIdOf, initials } from "../identity";
import { useMeeting } from "../meeting-context";

type Lobby = ReturnType<typeof useLobby>;

export function ParticipantsPanel({ metadata, lobby }: { metadata: RoomMetadata; lobby: Lobby }) {
  const { code, isHost, hostId } = useMeeting();
  const { toast } = useToast();
  const participants = useParticipants();
  const [filter, setFilter] = useState("");
  const [savingSetting, setSavingSetting] = useState(false);

  const sorted = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return participants
      .filter((p) => !q || (p.name ?? "").toLowerCase().includes(q))
      .sort((a, b) => {
        const rank = (p: Participant) =>
          p.isLocal ? 0 : identityIdOf(p.identity) === hostId ? 1 : p.attributes.hand ? 2 : 3;
        const r = rank(a) - rank(b);
        if (r !== 0) return r;
        if (a.attributes.hand && b.attributes.hand) return Number(a.attributes.hand) - Number(b.attributes.hand);
        return (a.name ?? "").localeCompare(b.name ?? "");
      });
  }, [filter, hostId, participants]);

  async function hostAction(path: string, body: unknown = {}, method: "POST" | "PATCH" = "POST") {
    try {
      await apiRequest(path, body, method);
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  }

  async function updateSetting(values: { is_locked?: boolean; waiting_room?: boolean }) {
    setSavingSetting(true);
    await hostAction(`meetings/${code}`, values, "PATCH");
    setSavingSetting(false);
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto">
        {isHost && lobby.waiting.length > 0 && (
          <section className="border-b border-ink-700 px-4 py-3">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-warn-400">
                Waiting ({lobby.waiting.length})
              </h3>
              {lobby.waiting.length > 1 && (
                <button className="text-xs font-semibold text-brand-400 hover:underline" onClick={lobby.admitAll}>
                  Admit all
                </button>
              )}
            </div>
            <ul className="space-y-2">
              {lobby.waiting.map((g) => (
                <li key={g.ticket} className="flex items-center gap-2">
                  <Avatar id={g.ticket} name={g.name} />
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {g.name}
                    {g.kind === "guest" && <span className="text-ink-400"> (guest)</span>}
                  </span>
                  <button className="btn-ghost px-2 py-1 text-xs" onClick={() => lobby.deny(g.ticket)}>
                    Deny
                  </button>
                  <button className="btn-primary px-2.5 py-1 text-xs" onClick={() => lobby.admit(g.ticket)}>
                    Admit
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        <div className="px-4 pt-3">
          <input
            aria-label="Find a participant"
            className="input py-2"
            placeholder="Find a participant"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <h3 className="px-4 pt-3 pb-1 text-xs font-semibold uppercase tracking-wide text-ink-400">
          In the meeting ({participants.length})
        </h3>
        <ul className="pb-3">
          {sorted.map((p) => (
            <ParticipantRow
              key={p.identity}
              participant={p}
              canModerate={isHost && !p.isLocal && identityIdOf(p.identity) !== hostId}
              isHostParticipant={identityIdOf(p.identity) === hostId}
              onAction={(action) =>
                hostAction(`meetings/${code}/participants/${encodeURIComponent(p.identity)}/${action}`)
              }
            />
          ))}
        </ul>
      </div>

      {isHost && (
        <div className="space-y-3 border-t border-ink-700 p-4">
          <button className="btn-secondary w-full" onClick={() => hostAction(`meetings/${code}/mute-all`)}>
            <MicOff size={16} /> Mute everyone
          </button>
          <Toggle
            label="Lock meeting"
            description="No one new can join"
            checked={metadata.locked}
            disabled={savingSetting}
            onChange={(v) => updateSetting({ is_locked: v })}
          />
          <Toggle
            label="Waiting room"
            description="Admit people before they join"
            checked={metadata.waiting_room}
            disabled={savingSetting}
            onChange={(v) => updateSetting({ waiting_room: v })}
          />
        </div>
      )}
    </div>
  );
}

function ParticipantRow({
  participant,
  canModerate,
  isHostParticipant,
  onAction,
}: {
  participant: Participant;
  canModerate: boolean;
  isHostParticipant: boolean;
  onAction: (action: "mute" | "remove" | "lower-hand") => void;
}) {
  const { name } = useParticipantInfo({ participant });
  const hand = useParticipantAttribute("hand", { participant });
  const { isMuted: micMuted } = useTrackMutedIndicator({ participant, source: Track.Source.Microphone });
  const { isMuted: camMuted } = useTrackMutedIndicator({ participant, source: Track.Source.Camera });
  const displayName = name || "Guest";

  return (
    <li className="group flex items-center gap-2 px-4 py-1.5 hover:bg-ink-850">
      <Avatar id={participant.identity} name={displayName} />
      <span className="min-w-0 flex-1 truncate text-sm">
        {displayName}
        <span className="text-ink-400">
          {participant.isLocal && " (You)"}
          {isHostParticipant && " · Host"}
        </span>
      </span>
      {hand && (
        <button
          title={canModerate ? "Lower hand" : "Hand raised"}
          disabled={!canModerate}
          onClick={() => onAction("lower-hand")}
          className="text-warn-400 enabled:hover:text-white"
        >
          <Hand size={16} />
        </button>
      )}
      {canModerate && !micMuted ? (
        <button title="Mute" onClick={() => onAction("mute")} className="text-ink-200 hover:text-red-300">
          <Mic size={16} />
        </button>
      ) : micMuted ? (
        <MicOff size={16} className="text-red-400" aria-label="Muted" />
      ) : (
        <Mic size={16} className="text-ink-200" aria-label="Unmuted" />
      )}
      {camMuted ? (
        <VideoOff size={16} className="text-ink-400" aria-label="Camera off" />
      ) : (
        <Video size={16} className="text-ink-200" aria-label="Camera on" />
      )}
      {canModerate && (
        <button
          title="Remove from meeting"
          onClick={() => {
            if (confirm(`Remove ${displayName}? They won't be able to rejoin.`)) onAction("remove");
          }}
          className="text-ink-400 opacity-100 hover:text-red-300 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
        >
          <UserMinus size={16} />
        </button>
      )}
    </li>
  );
}

function Avatar({ id, name }: { id: string; name: string }) {
  return (
    <span
      className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-semibold text-white"
      style={{ backgroundColor: `hsl(${avatarHue(id)} 45% 38%)` }}
    >
      {initials(name)}
    </span>
  );
}

function Toggle({
  label,
  description,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3">
      <span>
        <span className="block text-sm text-white">{label}</span>
        <span className="block text-xs text-ink-400">{description}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span className="relative h-6 w-11 shrink-0 rounded-full bg-ink-600 transition-colors peer-checked:bg-brand-500 peer-disabled:opacity-50 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-5" />
    </label>
  );
}
