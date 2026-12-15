"use client";

import { LiveKitRoom } from "@livekit/components-react";
import {
  type AudioCaptureOptions,
  DisconnectReason,
  type RoomOptions,
  type VideoCaptureOptions,
  VideoPresets,
} from "livekit-client";
import { useCallback, useMemo, useRef } from "react";

import { useToast } from "@/components/ui/toaster";
import type { JoinResponse } from "@/types/meeting";

import { identityIdOf } from "../identity";
import { resolveLiveKitUrl } from "../livekit-url";
import { MeetingContext, type MeetingContextValue } from "../meeting-context";
import type { MediaPrefs } from "../media-prefs";
import { MeetingRoom } from "./meeting-room";

interface LiveMeetingProps {
  join: JoinResponse;
  prefs: MediaPrefs;
  passcode: string | null;
  onEnded: (message: string, canRejoin: boolean) => void;
}

function describeDisconnect(reason?: DisconnectReason): { message: string; canRejoin: boolean } {
  switch (reason) {
    case DisconnectReason.CLIENT_INITIATED:
      return { message: "You left the meeting.", canRejoin: true };
    case DisconnectReason.ROOM_DELETED:
      return { message: "The host ended the meeting.", canRejoin: false };
    case DisconnectReason.PARTICIPANT_REMOVED:
      return { message: "You were removed from the meeting by the host.", canRejoin: false };
    case DisconnectReason.DUPLICATE_IDENTITY:
      return { message: "You joined this meeting from another window.", canRejoin: true };
    case DisconnectReason.SERVER_SHUTDOWN:
      return { message: "The meeting server restarted.", canRejoin: true };
    default:
      return { message: "You were disconnected from the meeting.", canRejoin: true };
  }
}

export function LiveMeeting({ join, prefs, passcode, onEnded }: LiveMeetingProps) {
  const { toast } = useToast();
  const connection = join.connection!;
  const lastSelfMute = useRef(0);

  // These objects must be stable: LiveKitRoom rebuilds the Room when they change.
  const options = useMemo<RoomOptions>(
    () => ({
      adaptiveStream: true,
      dynacast: true,
      publishDefaults: {
        simulcast: true,
        videoSimulcastLayers: [VideoPresets.h180, VideoPresets.h360],
        screenShareEncoding: { maxBitrate: 2_500_000, maxFramerate: 15 },
      },
      videoCaptureDefaults: { resolution: VideoPresets.h720.resolution },
      audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    }),
    [],
  );
  const audio = useMemo<AudioCaptureOptions | boolean>(
    () => (prefs.audio ? { deviceId: prefs.audioDeviceId } : false),
    [prefs.audio, prefs.audioDeviceId],
  );
  const video = useMemo<VideoCaptureOptions | boolean>(
    () => (prefs.video ? { deviceId: prefs.videoDeviceId } : false),
    [prefs.video, prefs.videoDeviceId],
  );

  const context = useMemo<MeetingContextValue>(
    () => ({
      code: join.room.code,
      isHost: join.is_host,
      hostId: join.room.host_id,
      selfId: identityIdOf(connection.participant_identity),
      passcode,
      markSelfMute: () => {
        lastSelfMute.current = Date.now();
      },
    }),
    [connection.participant_identity, join.is_host, join.room.code, join.room.host_id, passcode],
  );

  const handleDisconnected = useCallback(
    (reason?: DisconnectReason) => {
      const { message, canRejoin } = describeDisconnect(reason);
      onEnded(message, canRejoin);
    },
    [onEnded],
  );

  return (
    <MeetingContext.Provider value={context}>
      <LiveKitRoom
        serverUrl={resolveLiveKitUrl(connection.server_url)}
        token={connection.token}
        connect
        audio={audio}
        video={video}
        options={options}
        onDisconnected={handleDisconnected}
        onError={(err) => toast(err.message, "error")}
        onMediaDeviceFailure={(_failure, kind) =>
          toast(
            kind === "videoinput"
              ? "Couldn't start your camera. Check browser permissions."
              : "Couldn't start your microphone. Check browser permissions.",
            "error",
          )
        }
        className="flex h-dvh flex-col"
      >
        <MeetingRoom room={join.room} lastSelfMute={lastSelfMute} />
      </LiveKitRoom>
    </MeetingContext.Provider>
  );
}
