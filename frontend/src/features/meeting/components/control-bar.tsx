"use client";

import { useLocalParticipant, useParticipantAttribute, useRoomContext } from "@livekit/components-react";
import {
  Hand,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  MonitorX,
  PhoneOff,
  Smile,
  Users,
  Video,
  VideoOff,
} from "lucide-react";
import { useState } from "react";

import { useToast } from "@/components/ui/toaster";
import { apiRequest, errorMessage } from "@/services/api-service";

import { useMeeting } from "../meeting-context";
import { DeviceMenu } from "./device-menu";
import { REACTIONS } from "./reactions";

export type Panel = "chat" | "participants" | null;

interface ControlBarProps {
  panel: Panel;
  setPanel: (panel: Panel) => void;
  unreadChat: number;
  waitingCount: number;
  onReact: (emoji: string) => void;
}

export function ControlBar({ panel, setPanel, unreadChat, waitingCount, onReact }: ControlBarProps) {
  const room = useRoomContext();
  const { code, isHost, markSelfMute } = useMeeting();
  const { toast } = useToast();
  const { localParticipant, isMicrophoneEnabled, isCameraEnabled, isScreenShareEnabled } =
    useLocalParticipant();
  const hand = useParticipantAttribute("hand", { participant: localParticipant });
  const [busy, setBusy] = useState<string | null>(null);
  const [showReactions, setShowReactions] = useState(false);
  const [showLeave, setShowLeave] = useState(false);

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    try {
      await action();
    } catch (err) {
      const e = err as DOMException;
      // Cancelling the screen picker is not an error worth showing.
      if (e?.name !== "NotAllowedError" && e?.name !== "AbortError") toast(errorMessage(err), "error");
    } finally {
      setBusy(null);
    }
  }

  const toggleMic = () =>
    run("mic", async () => {
      if (isMicrophoneEnabled) markSelfMute();
      await localParticipant.setMicrophoneEnabled(!isMicrophoneEnabled);
    });
  const toggleCam = () => run("cam", () => localParticipant.setCameraEnabled(!isCameraEnabled));
  const toggleScreen = () =>
    run("screen", () =>
      localParticipant.setScreenShareEnabled(!isScreenShareEnabled, {
        audio: true,
        selfBrowserSurface: "exclude",
        surfaceSwitching: "include",
      }),
    );
  const toggleHand = () =>
    run("hand", () => localParticipant.setAttributes({ hand: hand ? "" : String(Date.now()) }));

  async function endForAll() {
    if (!confirm("End the meeting for everyone?")) return;
    await run("end", () => apiRequest(`meetings/${code}/end`, {}, "POST"));
  }

  return (
    <footer className="relative flex h-20 shrink-0 items-center justify-between gap-2 border-t border-ink-800 bg-ink-900 px-2 sm:px-4">
      <div className="flex items-center gap-1 sm:gap-2">
        <div className="flex items-center">
          <ControlButton
            label={isMicrophoneEnabled ? "Mute" : "Unmute"}
            active={isMicrophoneEnabled}
            danger={!isMicrophoneEnabled}
            busy={busy === "mic"}
            onClick={toggleMic}
            icon={isMicrophoneEnabled ? <Mic /> : <MicOff />}
          />
          <DeviceMenu kinds={["audioinput", "audiooutput"]} />
        </div>
        <div className="flex items-center">
          <ControlButton
            label={isCameraEnabled ? "Stop video" : "Start video"}
            active={isCameraEnabled}
            danger={!isCameraEnabled}
            busy={busy === "cam"}
            onClick={toggleCam}
            icon={isCameraEnabled ? <Video /> : <VideoOff />}
          />
          <DeviceMenu kinds={["videoinput"]} />
        </div>
      </div>

      <div className="flex items-center gap-1 sm:gap-2">
        {typeof navigator !== "undefined" && "getDisplayMedia" in (navigator.mediaDevices ?? {}) && (
          <ControlButton
            label={isScreenShareEnabled ? "Stop share" : "Share"}
            active={isScreenShareEnabled}
            highlight={isScreenShareEnabled}
            busy={busy === "screen"}
            onClick={toggleScreen}
            icon={isScreenShareEnabled ? <MonitorX /> : <MonitorUp />}
          />
        )}
        <div className="relative">
          <ControlButton
            label="React"
            onClick={() => setShowReactions((v) => !v)}
            icon={<Smile />}
          />
          {showReactions && (
            <div className="absolute bottom-full left-1/2 mb-2 flex -translate-x-1/2 gap-1 rounded-full border border-ink-700 bg-ink-800 p-1.5 shadow-xl">
              {REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  aria-label={`React ${emoji}`}
                  className="grid size-10 place-items-center rounded-full text-2xl hover:bg-ink-700"
                  onClick={() => {
                    onReact(emoji);
                    setShowReactions(false);
                  }}
                >
                  {emoji}
                </button>
              ))}
            </div>
          )}
        </div>
        <ControlButton
          label={hand ? "Lower hand" : "Raise hand"}
          highlight={Boolean(hand)}
          busy={busy === "hand"}
          onClick={toggleHand}
          icon={<Hand />}
        />
        <ControlButton
          label="Chat"
          highlight={panel === "chat"}
          badge={unreadChat}
          onClick={() => setPanel(panel === "chat" ? null : "chat")}
          icon={<MessageSquare />}
        />
        <ControlButton
          label="People"
          highlight={panel === "participants"}
          badge={isHost ? waitingCount : 0}
          onClick={() => setPanel(panel === "participants" ? null : "participants")}
          icon={<Users />}
        />
      </div>

      <div className="relative">
        <button
          className="btn-danger px-3 sm:px-4"
          onClick={() => (isHost ? setShowLeave((v) => !v) : room.disconnect())}
        >
          <PhoneOff size={18} />
          <span className="hidden sm:inline">{isHost ? "End" : "Leave"}</span>
        </button>
        {showLeave && (
          <div className="absolute right-0 bottom-full mb-2 w-56 overflow-hidden rounded-xl border border-ink-700 bg-ink-800 shadow-xl">
            <button
              className="block w-full px-4 py-3 text-left text-sm font-semibold text-red-300 hover:bg-ink-700"
              onClick={endForAll}
            >
              End meeting for all
            </button>
            <button
              className="block w-full px-4 py-3 text-left text-sm hover:bg-ink-700"
              onClick={() => room.disconnect()}
            >
              Leave meeting
            </button>
          </div>
        )}
      </div>
    </footer>
  );
}

function ControlButton({
  label,
  icon,
  onClick,
  active,
  danger,
  highlight,
  busy,
  badge,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  active?: boolean;
  danger?: boolean;
  highlight?: boolean;
  busy?: boolean;
  badge?: number;
}) {
  return (
    <button
      aria-label={label}
      aria-pressed={active ?? highlight}
      title={label}
      onClick={onClick}
      disabled={busy}
      className={`relative flex min-w-12 flex-col items-center gap-1 rounded-lg px-1.5 py-1.5 text-[11px] transition-colors disabled:opacity-60 sm:min-w-16 sm:px-2 ${
        highlight ? "bg-brand-500/20 text-brand-400" : "text-ink-200 hover:bg-ink-700"
      }`}
    >
      <span className={`[&>svg]:size-5 ${danger ? "text-red-400" : ""}`}>{icon}</span>
      <span className="hidden whitespace-nowrap sm:block">{label}</span>
      {badge ? (
        <span className="absolute top-0 right-1 min-w-5 rounded-full bg-danger-500 px-1 text-[10px] leading-5 font-bold text-white">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </button>
  );
}
