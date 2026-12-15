"use client";

import { Loader2 } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { useAuth } from "@/lib/auth/client";
import { ApiError, apiRequest, errorMessage } from "@/services/api-service";
import type { JoinResponse, MeetingPublic } from "@/types/meeting";

import { EndedScreen } from "./components/ended-screen";
import { LiveMeeting } from "./components/live-meeting";
import { Prejoin } from "./components/prejoin";
import { WaitingScreen } from "./components/waiting-screen";
import { type MediaPrefs, loadMediaPrefs } from "./media-prefs";

type Phase =
  | { kind: "loading" }
  | { kind: "unavailable"; message: string }
  | { kind: "prejoin"; notice?: string }
  | { kind: "waiting"; ticket: string }
  | { kind: "live"; join: JoinResponse }
  | { kind: "ended"; message: string; canRejoin: boolean };

/** Pre-join → (waiting room) → live meeting → ended, for one meeting code. */
export function MeetingFlow({ code }: { code: string }) {
  const { loading: authLoading } = useAuth();
  const search = useSearchParams();
  const [meeting, setMeeting] = useState<MeetingPublic | null>(null);
  const [phase, setPhase] = useState<Phase>({ kind: "loading" });
  const [prefs, setPrefs] = useState<MediaPrefs>(() => loadMediaPrefs());
  const [passcode, setPasscode] = useState(() => search.get("pwd") ?? "");

  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const info = await apiRequest<MeetingPublic>(`meetings/${code}`);
        if (!active) return;
        setMeeting(info);
        setPhase(
          info.ended ? { kind: "unavailable", message: "This meeting has ended." } : { kind: "prejoin" },
        );
      } catch (err) {
        if (!active) return;
        setPhase({
          kind: "unavailable",
          message:
            err instanceof ApiError && err.status === 404
              ? "This meeting doesn't exist. Check the code or link."
              : errorMessage(err),
        });
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [code, reloadKey]);

  useEffect(() => {
    if (meeting) document.title = `${meeting.title} · Meetlane`;
  }, [meeting]);

  const onJoined = useCallback((join: JoinResponse, media: MediaPrefs, pass: string) => {
    setPrefs(media);
    setPasscode(pass);
    if (join.status === "admitted") setPhase({ kind: "live", join });
    else if (join.status === "waiting" && join.ticket) setPhase({ kind: "waiting", ticket: join.ticket });
    else setPhase({ kind: "ended", message: "The host didn't let you into this meeting.", canRejoin: false });
  }, []);

  const onEnded = useCallback((message: string, canRejoin: boolean) => {
    setPhase({ kind: "ended", message, canRejoin });
  }, []);

  if (phase.kind === "loading" || authLoading) {
    return (
      <div className="flex flex-1 items-center justify-center text-ink-400">
        <Loader2 className="animate-spin" />
      </div>
    );
  }
  if (phase.kind === "unavailable") {
    return <EndedScreen message={phase.message} canRejoin={false} onRejoin={() => undefined} />;
  }
  if (phase.kind === "ended") {
    return (
      <EndedScreen
        message={phase.message}
        canRejoin={phase.canRejoin}
        onRejoin={() => {
          setPhase({ kind: "loading" });
          setReloadKey((k) => k + 1);
        }}
      />
    );
  }
  if (phase.kind === "waiting" && meeting) {
    return (
      <WaitingScreen
        code={code}
        ticket={phase.ticket}
        title={meeting.title}
        onAdmitted={(join) => setPhase({ kind: "live", join })}
        onEnded={onEnded}
        onCancel={() => setPhase({ kind: "prejoin" })}
      />
    );
  }
  if (phase.kind === "live") {
    return <LiveMeeting join={phase.join} prefs={prefs} passcode={passcode || null} onEnded={onEnded} />;
  }
  if (!meeting) return null;
  return (
    <Prejoin
      code={code}
      meeting={meeting}
      initialPrefs={prefs}
      initialPasscode={passcode}
      notice={phase.kind === "prejoin" ? phase.notice : undefined}
      onJoined={onJoined}
    />
  );
}
