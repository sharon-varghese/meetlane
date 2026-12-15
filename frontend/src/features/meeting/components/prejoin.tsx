"use client";

import { Loader2, Mic, MicOff, Video, VideoOff } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { useAuth } from "@/lib/auth/client";
import { ApiError, apiRequest, errorMessage } from "@/services/api-service";
import type { JoinResponse, MeetingPublic } from "@/types/meeting";

import { type MediaPrefs, loadGuestName, saveGuestName, saveMediaPrefs } from "../media-prefs";

interface PrejoinProps {
  code: string;
  meeting: MeetingPublic;
  initialPrefs: MediaPrefs;
  initialPasscode: string;
  notice?: string | null;
  onJoined: (join: JoinResponse, prefs: MediaPrefs, passcode: string) => void;
}

export function Prejoin({ code, meeting, initialPrefs, initialPasscode, notice, onJoined }: PrejoinProps) {
  const { identity, isUser, continueAsGuest } = useAuth();
  const [prefs, setPrefs] = useState<MediaPrefs>(initialPrefs);
  const [name, setName] = useState(() => (identity?.kind === "guest" ? identity.display_name : loadGuestName()));
  const [passcode, setPasscode] = useState(initialPasscode);
  const [passcodeError, setPasscodeError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(notice ?? null);
  const [busy, setBusy] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopPreview = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  // Local camera/mic preview. Released before joining so LiveKit can open the devices.
  useEffect(() => {
    let cancelled = false;
    async function start() {
      stopPreview();
      if (!prefs.audio && !prefs.video) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: prefs.audio ? { deviceId: prefs.audioDeviceId ? { exact: prefs.audioDeviceId } : undefined } : false,
          video: prefs.video
            ? {
                deviceId: prefs.videoDeviceId ? { exact: prefs.videoDeviceId } : undefined,
                width: { ideal: 1280 },
                height: { ideal: 720 },
              }
            : false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) videoRef.current.srcObject = stream;
        setMediaError(null);
        setDevices(await navigator.mediaDevices.enumerateDevices());
      } catch (err) {
        if (cancelled) return;
        const e = err as DOMException;
        setMediaError(
          e.name === "NotAllowedError"
            ? "Camera/microphone access is blocked. Allow it in your browser's site settings."
            : e.name === "NotFoundError" || e.name === "OverconstrainedError"
              ? "That camera or microphone wasn't found."
              : "Couldn't start your camera or microphone.",
        );
      }
    }
    void start();
    return () => {
      cancelled = true;
    };
  }, [prefs.audio, prefs.video, prefs.audioDeviceId, prefs.videoDeviceId, stopPreview]);

  useEffect(() => stopPreview, [stopPreview]);

  useEffect(() => {
    const onChange = async () => setDevices(await navigator.mediaDevices.enumerateDevices());
    navigator.mediaDevices?.addEventListener("devicechange", onChange);
    return () => navigator.mediaDevices?.removeEventListener("devicechange", onChange);
  }, []);

  const needsName = !isUser;
  const mics = devices.filter((d) => d.kind === "audioinput" && d.deviceId);
  const cams = devices.filter((d) => d.kind === "videoinput" && d.deviceId);

  async function join(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setPasscodeError(null);
    try {
      if (needsName) {
        const clean = name.trim();
        if (identity?.kind !== "guest" || identity.display_name !== clean) {
          await continueAsGuest(clean);
        }
        saveGuestName(clean);
      }
      const result = await apiRequest<JoinResponse>(
        `meetings/${code}/join`,
        { passcode: passcode || null },
        "POST",
      );
      saveMediaPrefs(prefs);
      stopPreview();
      onJoined(result, prefs, passcode);
    } catch (err) {
      if (err instanceof ApiError && err.code === "bad_passcode") setPasscodeError(err.message);
      else setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-8 px-5 py-10 lg:grid-cols-[1.4fr_1fr]">
      <div className="space-y-3">
        <div className="relative aspect-video overflow-hidden rounded-2xl bg-ink-850">
          {prefs.video && !mediaError ? (
            <video ref={videoRef} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
          ) : (
            <div className="grid h-full place-items-center text-sm text-ink-400">
              {mediaError ?? "Camera is off"}
            </div>
          )}
          <div className="absolute inset-x-0 bottom-4 flex justify-center gap-3">
            <PreviewToggle
              on={prefs.audio}
              label={prefs.audio ? "Turn off microphone" : "Turn on microphone"}
              onClick={() => setPrefs((p) => ({ ...p, audio: !p.audio }))}
              icon={prefs.audio ? <Mic size={20} /> : <MicOff size={20} />}
            />
            <PreviewToggle
              on={prefs.video}
              label={prefs.video ? "Turn off camera" : "Turn on camera"}
              onClick={() => setPrefs((p) => ({ ...p, video: !p.video }))}
              icon={prefs.video ? <Video size={20} /> : <VideoOff size={20} />}
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <DeviceSelect
            label="Microphone"
            devices={mics}
            value={prefs.audioDeviceId}
            onChange={(id) => setPrefs((p) => ({ ...p, audioDeviceId: id }))}
          />
          <DeviceSelect
            label="Camera"
            devices={cams}
            value={prefs.videoDeviceId}
            onChange={(id) => setPrefs((p) => ({ ...p, videoDeviceId: id }))}
          />
        </div>
      </div>

      <form onSubmit={join} className="space-y-5">
        <div>
          <p className="text-sm text-ink-400">{meeting.host_name}&apos;s meeting</p>
          <h1 className="text-2xl font-semibold text-white">{meeting.title}</h1>
          {meeting.waiting_room && !isUser && (
            <p className="mt-1 text-sm text-ink-400">The host will let you in.</p>
          )}
        </div>
        {needsName && (
          <div>
            <label className="label" htmlFor="name">
              Your name
            </label>
            <input
              id="name"
              className="input"
              value={name}
              maxLength={80}
              required
              autoFocus
              autoComplete="name"
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        )}
        {meeting.requires_passcode && (
          <div>
            <label className="label" htmlFor="passcode">
              Meeting passcode
            </label>
            <input
              id="passcode"
              className="input font-mono"
              value={passcode}
              maxLength={32}
              required={!isUser}
              onChange={(e) => {
                setPasscode(e.target.value.trim());
                setPasscodeError(null);
              }}
            />
            {passcodeError && <p className="mt-1 text-sm text-red-300">{passcodeError}</p>}
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-danger-500/15 px-3 py-2 text-sm text-red-200">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="btn-primary w-full py-3 text-base"
          disabled={busy || (needsName && !name.trim())}
        >
          {busy && <Loader2 size={18} className="animate-spin" />}
          {meeting.waiting_room && !isUser ? "Ask to join" : "Join now"}
        </button>
        {identity && (
          <p className="text-center text-xs text-ink-400">
            Joining as <span className="text-ink-200">{identity.display_name}</span>
            {identity.kind === "guest" && " (guest)"}
          </p>
        )}
      </form>
    </div>
  );
}

function PreviewToggle({
  on,
  label,
  icon,
  onClick,
}: {
  on: boolean;
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`grid size-12 place-items-center rounded-full border transition-colors ${
        on ? "border-white/30 bg-black/40 text-white hover:bg-black/60" : "border-transparent bg-danger-500 text-white"
      }`}
    >
      {icon}
    </button>
  );
}

function DeviceSelect({
  label,
  devices,
  value,
  onChange,
}: {
  label: string;
  devices: MediaDeviceInfo[];
  value?: string;
  onChange: (id: string) => void;
}) {
  return (
    <div>
      <label className="label">{label}</label>
      <select
        className="input"
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        disabled={devices.length === 0}
      >
        {devices.length === 0 && <option value="">Default</option>}
        {devices.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || `${label} ${i + 1}`}
          </option>
        ))}
      </select>
    </div>
  );
}
