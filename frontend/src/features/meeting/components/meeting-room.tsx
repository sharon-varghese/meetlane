"use client";

import {
  RoomAudioRenderer,
  useConnectionState,
  useLocalParticipant,
  useRoomContext,
  useStartAudio,
} from "@livekit/components-react";
import { ConnectionState, type Participant, RoomEvent, Track, type TrackPublication } from "livekit-client";
import { Loader2, Volume2, X } from "lucide-react";
import { type RefObject, useEffect, useState } from "react";

import { useToast } from "@/components/ui/toaster";
import type { RoomInfo } from "@/types/meeting";

import { useLobby } from "../hooks/use-lobby";
import { useMeetingChat } from "../hooks/use-meeting-chat";
import { useRoomMetadata } from "../hooks/use-room-metadata";
import { useMeeting } from "../meeting-context";
import { ChatPanel } from "./chat-panel";
import { ControlBar, type Panel } from "./control-bar";
import { ParticipantsPanel } from "./participants-panel";
import { ReactionsOverlay, useReactions } from "./reactions";
import { Stage } from "./stage";
import { TopBar } from "./top-bar";

const JOIN_TOAST_LIMIT = 15; // don't announce arrivals in big meetings

export function MeetingRoom({ room: roomInfo, lastSelfMute }: { room: RoomInfo; lastSelfMute: RefObject<number> }) {
  const { code, isHost, selfId } = useMeeting();
  const room = useRoomContext();
  const { toast } = useToast();
  const connectionState = useConnectionState();
  const metadata = useRoomMetadata(roomInfo);
  const [panel, setPanel] = useState<Panel>(null);
  const chat = useMeetingChat(code, selfId, panel === "chat");
  const lobby = useLobby(code, isHost);
  const reactions = useReactions();

  // Room-level notifications.
  useEffect(() => {
    const onJoin = (p: Participant) => {
      if (room.numParticipants <= JOIN_TOAST_LIMIT) toast(`${p.name || "A guest"} joined`);
    };
    const onLeave = (p: Participant) => {
      if (room.numParticipants < JOIN_TOAST_LIMIT) toast(`${p.name || "A guest"} left`);
    };
    const onMuted = (pub: TrackPublication, p: Participant) => {
      // A mic mute we didn't just do ourselves came from the host.
      if (p.isLocal && pub.source === Track.Source.Microphone && Date.now() - lastSelfMute.current > 1500) {
        toast("The host muted your microphone");
      }
    };
    room.on(RoomEvent.ParticipantConnected, onJoin);
    room.on(RoomEvent.ParticipantDisconnected, onLeave);
    room.on(RoomEvent.TrackMuted, onMuted);
    return () => {
      room.off(RoomEvent.ParticipantConnected, onJoin);
      room.off(RoomEvent.ParticipantDisconnected, onLeave);
      room.off(RoomEvent.TrackMuted, onMuted);
    };
  }, [lastSelfMute, room, toast]);

  if (connectionState === ConnectionState.Connecting && !room.localParticipant.identity) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 text-ink-400">
        <Loader2 className="animate-spin" />
        Connecting to the meeting…
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col bg-ink-950">
      <TopBar metadata={metadata} />
      {connectionState === ConnectionState.Reconnecting && (
        <div className="flex items-center justify-center gap-2 bg-warn-400/15 py-1.5 text-sm text-warn-400">
          <Loader2 size={14} className="animate-spin" /> Connection lost. Reconnecting…
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        <Stage />
        {panel && (
          <aside className="absolute inset-0 z-20 flex flex-col border-l border-ink-700 bg-ink-900 sm:static sm:w-80 sm:shrink-0">
            <div className="flex items-center justify-between border-b border-ink-700 px-4 py-3">
              <h2 className="font-semibold text-white">{panel === "chat" ? "Chat" : "Participants"}</h2>
              <button aria-label="Close panel" onClick={() => setPanel(null)} className="text-ink-400 hover:text-white">
                <X size={18} />
              </button>
            </div>
            {panel === "chat" ? (
              <ChatPanel messages={chat.messages} onSend={chat.send} />
            ) : (
              <ParticipantsPanel metadata={metadata} lobby={lobby} />
            )}
          </aside>
        )}
        <ReactionsOverlay reactions={reactions.items} />
      </div>

      <ControlBar
        panel={panel}
        setPanel={setPanel}
        unreadChat={chat.unread}
        waitingCount={lobby.waiting.length}
        onReact={reactions.send}
      />
      <RoomAudioRenderer />
      <StartAudioPrompt />
      <LocalPublishGuard />
    </div>
  );
}

/** Browsers block autoplay until the user interacts; offer a one-click fix. */
function StartAudioPrompt() {
  const room = useRoomContext();
  const { mergedProps, canPlayAudio } = useStartAudio({ room, props: {} });
  if (canPlayAudio) return null;
  return (
    <button
      {...mergedProps}
      style={undefined}
      className="btn-primary absolute top-16 left-1/2 z-30 -translate-x-1/2 shadow-xl"
    >
      <Volume2 size={16} /> Click to enable audio
    </button>
  );
}

/** Surfaces publish failures (e.g. device taken by another app) that would otherwise be silent. */
function LocalPublishGuard() {
  const { lastCameraError, lastMicrophoneError } = useLocalParticipant();
  const { toast } = useToast();
  useEffect(() => {
    if (lastCameraError) toast(`Camera: ${lastCameraError.message}`, "error");
  }, [lastCameraError, toast]);
  useEffect(() => {
    if (lastMicrophoneError) toast(`Microphone: ${lastMicrophoneError.message}`, "error");
  }, [lastMicrophoneError, toast]);
  return null;
}
