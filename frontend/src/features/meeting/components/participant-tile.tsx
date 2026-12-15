"use client";

import {
  type TrackReferenceOrPlaceholder,
  VideoTrack,
  isTrackReference,
  useConnectionQualityIndicator,
  useIsMuted,
  useIsSpeaking,
  useParticipantAttribute,
  useParticipantInfo,
  useTrackMutedIndicator,
} from "@livekit/components-react";
import { ConnectionQuality, Track } from "livekit-client";
import { Hand, MicOff, MonitorUp, SignalLow } from "lucide-react";

import { avatarHue, identityIdOf, initials } from "../identity";
import { useMeeting } from "../meeting-context";

interface ParticipantTileProps {
  trackRef: TrackReferenceOrPlaceholder;
  /** Fit the whole frame (screen shares) instead of cropping to fill. */
  contain?: boolean;
  compact?: boolean;
}

export function ParticipantTile({ trackRef, contain = false, compact = false }: ParticipantTileProps) {
  const { hostId } = useMeeting();
  const participant = trackRef.participant;
  const { name } = useParticipantInfo({ participant });
  const speaking = useIsSpeaking(participant);
  const videoMuted = useIsMuted(trackRef);
  const { isMuted: micMuted } = useTrackMutedIndicator({
    participant,
    source: Track.Source.Microphone,
  });
  const hand = useParticipantAttribute("hand", { participant });
  const { quality } = useConnectionQualityIndicator({ participant });

  const isScreen = trackRef.source === Track.Source.ScreenShare;
  const showVideo = isTrackReference(trackRef) && !videoMuted;
  const displayName = name || "Guest";
  const isHost = identityIdOf(participant.identity) === hostId;
  const hue = avatarHue(participant.identity);

  return (
    <div
      className={`relative h-full w-full overflow-hidden rounded-xl bg-ink-850 ring-2 transition-shadow ${
        speaking && !isScreen ? "ring-success-500" : "ring-transparent"
      }`}
    >
      {showVideo ? (
        <VideoTrack
          trackRef={trackRef}
          className={`${contain || isScreen ? "lk-video-contain" : "lk-video-fill"} ${
            participant.isLocal && !isScreen ? "-scale-x-100" : ""
          }`}
        />
      ) : (
        <div className="grid h-full w-full place-items-center">
          <span
            className={`grid place-items-center rounded-full font-semibold text-white ${
              compact ? "size-10 text-sm" : "size-16 text-xl sm:size-20 sm:text-2xl"
            }`}
            style={{ backgroundColor: `hsl(${hue} 45% 38%)` }}
          >
            {initials(displayName)}
          </span>
        </div>
      )}

      {hand && !isScreen && (
        <span className="absolute top-2 left-2 grid size-8 place-items-center rounded-full bg-warn-400 text-ink-950 shadow">
          <Hand size={16} />
        </span>
      )}
      {quality === ConnectionQuality.Poor && (
        <span
          title="Poor connection"
          className="absolute top-2 right-2 grid size-7 place-items-center rounded-full bg-black/60 text-warn-400"
        >
          <SignalLow size={14} />
        </span>
      )}

      <div className="absolute bottom-2 left-2 flex max-w-[calc(100%-1rem)] items-center gap-1.5 rounded-md bg-black/60 px-2 py-1 text-xs text-white">
        {isScreen ? (
          <MonitorUp size={12} className="shrink-0" />
        ) : (
          micMuted && <MicOff size={12} className="shrink-0 text-red-400" />
        )}
        <span className="truncate">
          {isScreen ? `${displayName}'s screen` : displayName}
          {participant.isLocal && !isScreen && " (You)"}
        </span>
        {isHost && !isScreen && !compact && (
          <span className="rounded bg-brand-500/80 px-1 text-[10px] font-semibold uppercase">Host</span>
        )}
      </div>
    </div>
  );
}
